"""
CSV Parser Service for Device Monitoring Dashboard

This service parses the complex CSV files that contain device monitoring data.
The CSV files have a specific multi-section format with different data types
organized in separate sections.
"""
import csv
import re
from typing import List, Dict, Any, Optional, Tuple
from io import StringIO
import logging
from pathlib import Path
from datetime import datetime, timedelta

from ..models import DeviceData

logger = logging.getLogger(__name__)


class CSVParseError(Exception):
    """Custom exception for CSV parsing errors"""
    pass


class DeviceCSVParser:
    """
    Parser for device monitoring CSV files with .ubievents format.
    
    The CSV files have a specific format:
    1. First line: .ubievents filename containing metadata (TagID, date, time)
    2. Multiple data sections with headers and values:
       - Basic metrics (Events, sightings, sightings%)
       - Events with measurements from N sensors
       - Events with angles from N sensors  
       - Events with TDOAs from N sensors
       - Various threshold-based metrics (outages, jumps, etc.)
       - Reset information
       - Additional metrics (sequence issues, delays, shutdowns)
    """
    
    def __init__(self):
        self.reset_parser_state()
    
    def reset_parser_state(self):
        """Reset the parser state for processing a new file"""
        self.current_tag_data = {}
        self.parsed_devices = []
        self.all_device_records = []  # Store all records without eliminating duplicates
        self.all_device_records = []  # Store all device records without eliminating duplicates
        
    def parse_csv_file(self, file_path: str, shift_duration: str = "8") -> List[DeviceData]:
        """
        Parse a CSV file and return a list of DeviceData objects.
        
        Args:
            file_path: Path to the CSV file to parse
            shift_duration: Shift duration as string number (e.g., "8", "12", "24")
            
        Returns:
            List of DeviceData objects
            
        Raises:
            CSVParseError: If the file cannot be parsed
        """
        try:
            # Validate file exists and is readable
            if not Path(file_path).exists():
                raise CSVParseError(f"File does not exist: {file_path}")
            
            if not Path(file_path).is_file():
                raise CSVParseError(f"Path is not a file: {file_path}")
            
            # Check file size
            file_size = Path(file_path).stat().st_size
            if file_size == 0:
                raise CSVParseError(f"File is empty: {file_path}")
            
            # Log file size for monitoring
            if file_size > 100 * 1024 * 1024:  # Log for files > 100MB
                logger.info(f"Processing large file: {file_size / (1024*1024):.1f}MB")
            
            # Read file with proper encoding handling
            try:
                with open(file_path, 'r', encoding='utf-8') as file:
                    content = file.read()
            except UnicodeDecodeError:
                # Try with different encoding
                try:
                    with open(file_path, 'r', encoding='latin-1') as file:
                        content = file.read()
                    logger.warning(f"File {file_path} read with latin-1 encoding")
                except UnicodeDecodeError as e:
                    raise CSVParseError(f"Unable to decode file {file_path}: {str(e)}")
            
            # Validate content before parsing
            if not content.strip():
                raise CSVParseError(f"File contains no data: {file_path}")
            
            return self.parse_csv_content(content, file_path, shift_duration)
            
        except CSVParseError:
            raise
        except Exception as e:
            logger.error(f"Error reading CSV file {file_path}: {str(e)}")
            raise CSVParseError(f"Failed to read CSV file: {str(e)}")
    
    def parse_csv_content(self, content: str, filename: str = "unknown", shift_duration: str = "8") -> List[DeviceData]:
        """
        Parse CSV content string and return DeviceData objects.
        
        Expected format: First line contains .ubievents filename with metadata,
        followed by data sections with headers and values.
        
        Args:
            content: CSV file content as string (must start with .ubievents line)
            filename: Name of the file being parsed (for error reporting)
            shift_duration: Shift duration as string number (e.g., "8", "12", "24")
            
        Returns:
            List of DeviceData objects
            
        Raises:
            CSVParseError: If file is not format or cannot be parsed
        """
        # Reset parser state for this file
        self.current_tag_data = {}
        self.all_device_records = []
        
        try:
            # Basic content validation
            if not content.strip():
                raise CSVParseError(f"Empty CSV content in {filename}")
            
            # Validate and convert shift duration
            duration_hours = self.validate_shift_duration(shift_duration)
            
            # Split content into lines
            lines = content.strip().split('\n')
            if not lines:
                raise CSVParseError("Empty CSV content")
            
            # Process .ubievents sections
            self._process_ubievents_sections(lines, duration_hours)
            
            # Add shift duration to all records
            for record in self.all_device_records:
                record["shift_duration_hours"] = duration_hours
            
            # Convert parsed data to DeviceData objects
            device_data_list = []
            for record in self.all_device_records:
                try:
                    device_data = self._create_device_data_from_record(record)
                    device_data_list.append(device_data)
                except Exception as e:
                    logger.warning(f"Failed to create DeviceData for record: {str(e)}")
                    continue
            
            if not device_data_list:
                logger.warning(f"No valid device data found in {filename}")
                return []  # Return empty list instead of error
            
            logger.info(f"Successfully parsed {len(device_data_list)} devices from {filename}")
            return device_data_list
            
        except CSVParseError:
            raise
        except Exception as e:
            logger.error(f"Error parsing CSV content from {filename}: {str(e)}")
            raise CSVParseError(f"Failed to parse CSV content: {str(e)}")
    

    
    def _process_ubievents_sections(self, lines: List[str], duration_hours: int):
        """
        Process multiple .ubievents sections in the file.
        Each .ubievents line starts a new shift section.
        Only processes sections with valid .ubievents format (16-character TagID).
        
        Args:
            lines: List of lines from the CSV content
            duration_hours: Shift duration in hours
        """
        i = 0
        processed_sections = 0
        skipped_sections = 0
        
        while i < len(lines):
            line = lines[i].strip()
            
            # Check if this is a .ubievents line
            if '.ubievents' in line:
                # First validate the .ubievents line format before processing
                if not self._is_valid_ubievents_format(line):
                    logger.debug(f"Skipping section with invalid .ubievents format at line {i}: {line}")
                    skipped_sections += 1
                    i += 1
                    continue
                
                try:
                    # Extract date, time, and location cell from this .ubievents line
                    date_str, time_str, location_cell = self._extract_date_time_from_ubievents(line, duration_hours)
                    
                    # Find the end of this section (next .ubievents line or end of file)
                    section_start = i + 1
                    section_end = len(lines)
                    
                    for j in range(section_start, len(lines)):
                        if '.ubievents' in lines[j]:
                            section_end = j
                            break
                    
                    # Process this section's data
                    section_lines = lines[section_start:section_end]
                    try:
                        self._process_csv_lines(section_lines, date_str, time_str, location_cell)
                        processed_sections += 1
                        logger.debug(f"Successfully processed section starting at line {i}")
                    except Exception as e:
                        logger.warning(f"Failed to process section starting at line {i}: {str(e)}")
                        # Continue processing other sections
                    
                    # Move to the next section
                    i = section_end
                except Exception as e:
                    logger.warning(f"Failed to extract date/time from .ubievents line at {i}: {str(e)}")
                    i += 1
            else:
                i += 1
        
        logger.info(f"Processed {processed_sections} valid sections from file (skipped {skipped_sections} invalid sections)")

    def extract_tag_id_from_ubievents(self, ubievents_line: str) -> str:
        """
        Extract TagID from positions 0-16 and format as MAC address.
        This function assumes the line has already been validated for proper format.
        
        Expected format: "0000060000020A94_DEVICE_LC_B01_240404_0600.ubievents"
        TagID is at positions 0-15 (16 characters): "0000060000020A94" -> "00:00:06:00:00:02:0A:94"
        
        Args:
            ubievents_line: The .ubievents line from CSV (pre-validated)
            
        Returns:
            Formatted MAC address string
        """
        try:
            ubievents_line = ubievents_line.strip()
            
            # Extract raw TagID from positions 0-15 (16 characters total)
            # Since we pre-validate, this should always be valid
            raw_tag = ubievents_line[0:16]
            
            # Format as MAC address: "0000060000020A94" -> "00:00:06:00:00:02:0A:94"
            mac_parts = []
            for i in range(0, len(raw_tag), 2):
                mac_parts.append(raw_tag[i:i+2].upper())
            
            formatted_tag_id = ':'.join(mac_parts)
            return formatted_tag_id
            
        except Exception as e:
            logger.warning(f"Error extracting TagID from pre-validated .ubievents line {ubievents_line}: {str(e)}")
            return "unknown"
    
    def extract_date_from_ubievents(self, ubievents_line: str) -> str:
        """
        Extract date from .ubievents line and convert YYMMDD to YYYY-MM-DD.
        
        Expected format: "0000060000020A94_DEVICE_LC_B01_240404_0600.ubievents"
        Date is found by splitting by underscore and taking part 4: "240404" -> "2024-04-04"
        
        Args:
            ubievents_line: The .ubievents line from CSV
            
        Returns:
            Formatted date string (YYYY-MM-DD) or "unknown" if parsing fails
        """
        try:
            ubievents_line = ubievents_line.strip()
            
            # Split by underscore to get parts - be flexible with format variations
            parts = ubievents_line.split('_')
            if len(parts) < 5:
                logger.debug(f"Invalid .ubievents line format (not enough parts): {ubievents_line}")
                return "unknown"
            
            # Extract date from part 4 (0-indexed) - this contains the YYMMDD format
            date_raw = parts[4]
            
            # Validate it's 6 digits
            if len(date_raw) != 6 or not date_raw.isdigit():
                logger.debug(f"Invalid date format in .ubievents line: {date_raw}")
                return "unknown"
            
            # Convert YYMMDD to YYYY-MM-DD
            year = f"20{date_raw[0:2]}"
            month = date_raw[2:4]
            day = date_raw[4:6]
            
            # Basic validation
            if not (1 <= int(month) <= 12):
                logger.debug(f"Invalid month in date: {month}")
                return "unknown"
            
            if not (1 <= int(day) <= 31):
                logger.debug(f"Invalid day in date: {day}")
                return "unknown"
            
            formatted_date = f"{year}-{month}-{day}"
            return formatted_date
            
        except Exception as e:
            logger.debug(f"Error extracting date from .ubievents line {ubievents_line}: {str(e)}")
            return "unknown"
    
    def extract_time_from_ubievents(self, ubievents_line: str) -> str:
        """
        Extract time from .ubievents line and convert HHMM to HH:MM.
        
        Expected format: "0000060000020A94_DEVICE_LC_B01_240404_0600.ubievents"
        Time is found by splitting by underscore and taking part 5: "0600.ubievents" -> "06:00"
        
        Args:
            ubievents_line: The .ubievents line from CSV
            
        Returns:
            Formatted time string (HH:MM) or "unknown" if parsing fails
        """
        try:
            ubievents_line = ubievents_line.strip()
            
            # Split by underscore to get parts - be flexible with format variations
            parts = ubievents_line.split('_')
            if len(parts) < 6:
                logger.debug(f"Invalid .ubievents line format (not enough parts): {ubievents_line}")
                return "unknown"
            
            # Extract time from part 5 (0-indexed) and remove .ubievents extension
            time_part = parts[5].replace('.ubievents', '')
            
            # Validate it's 4 digits (HHMM format)
            if len(time_part) != 4 or not time_part.isdigit():
                logger.debug(f"Invalid time format in .ubievents line: {time_part}")
                return "unknown"
            
            # Convert HHMM to HH:MM
            hour = time_part[0:2]
            minute = time_part[2:4]
            
            # Basic validation
            if not (0 <= int(hour) <= 23):
                logger.debug(f"Invalid hour in time: {hour}")
                return "unknown"
            
            if not (0 <= int(minute) <= 59):
                logger.debug(f"Invalid minute in time: {minute}")
                return "unknown"
            
            formatted_time = f"{hour}:{minute}"
            return formatted_time
            
        except Exception as e:
            logger.debug(f"Error extracting time from .ubievents line {ubievents_line}: {str(e)}")
            return "unknown"

    def extract_location_cell_from_ubievents(self, ubievents_line: str) -> str:
        """
        Extract location cell from .ubievents line.
        
        Expected format: "0000060000020A94_DEVICE_LC_B01_240404_0600.ubievents"
        Location cell is found by splitting by underscore and taking part 3: "B01"
        
        Args:
            ubievents_line: The .ubievents line from CSV
            
        Returns:
            Location cell string or "unknown" if parsing fails
        """
        try:
            ubievents_line = ubievents_line.strip()
            
            # Split by underscore to get parts
            parts = ubievents_line.split('_')
            if len(parts) < 4:
                logger.debug(f"Invalid .ubievents line format (not enough parts): {ubievents_line}")
                return "unknown"
            
            # Extract location cell from part 3 (0-indexed)
            # Expected format: part 2 should be "LC" and part 3 should be the location cell
            if len(parts) > 2 and parts[2] == "LC":
                location_cell = parts[3]
                
                # Basic validation - should not be empty
                if not location_cell:
                    logger.debug(f"Empty location cell in .ubievents line: {ubievents_line}")
                    return "unknown"
                
                return location_cell
            else:
                logger.debug(f"LC not found in expected position in .ubievents line: {ubievents_line}")
                return "unknown"
            
        except Exception as e:
            logger.debug(f"Error extracting location cell from .ubievents line {ubievents_line}: {str(e)}")
            return "unknown"
    
    def _is_valid_ubievents_format(self, ubievents_line: str) -> bool:
        """
        Check if a .ubievents line has valid format with 16-character TagID.
        
        Args:
            ubievents_line: The .ubievents line to validate
            
        Returns:
            True if the line has valid format, False otherwise
        """
        try:
            ubievents_line = ubievents_line.strip()
            
            # Must contain .ubievents
            if '.ubievents' not in ubievents_line:
                return False
            
            # Must be at least 16 characters long for TagID
            if len(ubievents_line) < 16:
                return False
            
            # First 16 characters must be hexadecimal (TagID)
            tag_id_part = ubievents_line[0:16]
            if not all(c in '0123456789ABCDEFabcdef' for c in tag_id_part):
                return False
            
            # Must have proper structure when split by underscore
            parts = ubievents_line.split('_')
            if len(parts) < 6:
                return False
            
            # Must end with .ubievents
            if not ubievents_line.endswith('.ubievents'):
                return False
            
            return True
            
        except Exception:
            return False

    def parse_ubievents_line(self, ubievents_line: str) -> Tuple[str, str, str, str]:
        """
        Parse a complete .ubievents line to extract TagID, date, time, and location cell.
        This function assumes the line has already been validated for proper format.
        
        Args:
            ubievents_line: The .ubievents line from CSV (pre-validated)
            
        Returns:
            Tuple of (tag_id, date, time, location_cell)
        """
        try:
            # Extract each component - since line is pre-validated, these should succeed
            tag_id = self.extract_tag_id_from_ubievents(ubievents_line)
            date = self.extract_date_from_ubievents(ubievents_line)
            time = self.extract_time_from_ubievents(ubievents_line)
            location_cell = self.extract_location_cell_from_ubievents(ubievents_line)
            
            return tag_id, date, time, location_cell
            
        except Exception as e:
            logger.warning(f"Error parsing pre-validated .ubievents line {ubievents_line}: {str(e)}")
            return "unknown", "unknown", "unknown", "unknown"





    def validate_shift_duration(self, shift_duration: str) -> int:
        """
        Validate shift duration values and convert to hours.
        
        Args:
            shift_duration: Shift duration as string number (e.g., "8", "12.5")
            
        Returns:
            Duration in hours as integer
            
        Raises:
            ValueError: If shift duration is not a positive number
        """
        try:
            # Convert to float
            duration_hours = float(shift_duration)
            
            # Validate it's a positive number
            if duration_hours <= 0:
                raise ValueError(f"Invalid shift duration: {shift_duration}. Must be a positive number greater than 0")
            
            # Convert to integer (round to nearest hour)
            return int(round(duration_hours))
            
        except ValueError as e:
            if "positive number" in str(e):
                raise  # Re-raise our custom error
            raise ValueError(f"Invalid shift duration format: {shift_duration}. Must be a positive number")
    
    def calculate_shift_time_range(self, start_time: str, duration_hours: int) -> str:
        """
        Calculate end time by adding shift duration to start time and format as time range.
        Handles time rollover when shift crosses midnight.
        
        Args:
            start_time: Start time in HH:MM format
            duration_hours: Shift duration in hours (any positive integer)
            
        Returns:
            Formatted time range as "HH:MM - HH:MM"
            
        Raises:
            ValueError: If start_time format is invalid or duration_hours is not valid
        """
        try:
            # Validate duration
            if duration_hours <= 0:
                raise ValueError(f"Invalid duration hours: {duration_hours}. Must be a positive number greater than 0")
            
            # Parse start time
            start = datetime.strptime(start_time, "%H:%M")
            
            # Calculate end time by adding duration
            end = start + timedelta(hours=duration_hours)
            
            # Format times - handle day rollover by just showing the time part
            start_formatted = start.strftime("%H:%M")
            end_formatted = end.strftime("%H:%M")
            
            return f"{start_formatted} - {end_formatted}"
            
        except ValueError as e:
            if "time data" in str(e):
                raise ValueError(f"Invalid start_time format: {start_time}. Expected HH:MM format")
            raise
        except Exception as e:
            raise ValueError(f"Error calculating shift time range: {str(e)}")

    def _extract_date_time_from_ubievents(self, ubievents_line: str, shift_duration: int = 8) -> Tuple[str, str, str]:
        """
        Extract date, time, and location cell information from .ubievents line.
        
        Expected format: "0000060000020A94_M371B40_LC_B01_240404_0600.ubievents"
        
        Args:
            ubievents_line: The .ubievents line from CSV
            shift_duration: Shift duration in hours (default: 8)
            
        Returns:
            Tuple of (date_string, time_string, location_cell)
        """
        try:
            # Use the new parsing functions
            tag_id, date, start_time, location_cell = self.parse_ubievents_line(ubievents_line)
            
            if date == "unknown" or start_time == "unknown":
                return "unknown", "unknown", "unknown"
            
            # Calculate shift time range using the new function
            try:
                time_str = self.calculate_shift_time_range(start_time, shift_duration)
            except Exception as e:
                logger.warning(f"Error calculating shift time range: {str(e)}")
                time_str = start_time
            
            return date, time_str, location_cell
            
        except Exception as e:
            logger.warning(f"Error extracting date/time/location from .ubievents line {ubievents_line}: {str(e)}")
            return "unknown", "unknown", "unknown"
    
    def _process_csv_lines(self, lines: List[str], date_str: str, time_str: str, location_cell: str):
        """Process all lines in the CSV file"""
        i = 0
        while i < len(lines):
            line = lines[i].strip()
            
            # Skip empty lines and file path lines
            if not line or line.startswith('HC') or line.startswith('no sightings') or line.startswith('no event'):
                i += 1
                continue
            
            # Check if this is a header line
            if self._is_header_line(line):
                i = self._process_data_section(lines, i, date_str, time_str, location_cell)
            else:
                i += 1
    
    def _is_header_line(self, line: str) -> bool:
        """Check if a line is a data section header"""
        headers = [
            "Tag ID,Events,sightings,sightings%",
            "Tag ID,Events with meas from",
            "Tag ID,Events with angles from",
            "Tag ID,Events with tdoas from",
            "Tag ID,no sightings for at least",
            "Tag ID,Successful Resets",
            "Tag ID,sequence id out of order,measurement delayed,tag shutdowns"
        ]
        
        return any(line.startswith(header) for header in headers)
    
    def _process_data_section(self, lines: List[str], start_idx: int, date_str: str, time_str: str, location_cell: str) -> int:
        """
        Process a data section starting from the header line.
        
        Returns the next line index to process.
        """
        header_line = lines[start_idx].strip()
        
        # Process the data line(s) following the header
        data_idx = start_idx + 1
        while data_idx < len(lines):
            data_line = lines[data_idx].strip()
            
            # Stop if we hit an empty line, another header, or file path
            if (not data_line or 
                self._is_header_line(data_line) or 
                data_line.startswith('HC') or
                data_line.startswith('no sightings') or
                data_line.startswith('no event')):
                break
            
            # Parse the data line
            self._parse_data_line(header_line, data_line, date_str, time_str, location_cell)
            data_idx += 1
        
        return data_idx
    
    def _parse_data_line(self, header_line: str, data_line: str, date_str: str, time_str: str, location_cell: str):
        """Parse a single data line based on its header"""
        try:
            # Parse CSV data
            header_reader = csv.reader(StringIO(header_line))
            data_reader = csv.reader(StringIO(data_line))
            
            headers = next(header_reader)
            data_values = next(data_reader)
            
            if len(headers) != len(data_values):
                logger.warning(f"Header/data length mismatch: {len(headers)} vs {len(data_values)}")
                return
            
            # Extract Tag ID (always first column)
            tag_id = data_values[0]
            
            # Find existing record for this tag_id in the current file processing
            # (same TagID, Date, Time, LocationCell means same device in same file)
            # But allow duplicates across different files
            current_record = None
            for record in self.all_device_records:
                if (record['TagID'] == tag_id and 
                    record['Date'] == date_str and 
                    record['Time'] == time_str and
                    record['LocationCell'] == location_cell):
                    current_record = record
                    break
            
            if current_record is None:
                # Create new record for this device
                current_record = {
                    'TagID': tag_id,
                    'Date': date_str,
                    'Time': time_str,
                    'LocationCell': location_cell
                }
                self.all_device_records.append(current_record)
            
            # Process based on header type
            if "Events,sightings,sightings%" in header_line:
                self._parse_basic_metrics_to_record(current_record, headers, data_values)
            elif "Events with meas from" in header_line:
                self._parse_measurement_sensors_to_record(current_record, headers, data_values)
            elif "Events with angles from" in header_line:
                self._parse_angle_sensors_to_record(current_record, headers, data_values)
            elif "Events with tdoas from" in header_line:
                self._parse_tdoa_sensors_to_record(current_record, headers, data_values)
            elif "no sightings for at least" in header_line:
                self._parse_threshold_metrics_to_record(current_record, headers, data_values)
            elif "Successful Resets" in header_line:
                self._parse_resets_to_record(current_record, headers, data_values)
            elif "sequence id out of order" in header_line:
                self._parse_additional_metrics_to_record(current_record, headers, data_values)
                
        except Exception as e:
            logger.warning(f"Error parsing data line: {str(e)}")
    
    def _parse_basic_metrics_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse basic metrics: Events, sightings, sightings%"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                if header == "Events":
                    record["Events"] = self._safe_int(values[i])
                elif header == "sightings":
                    record["Sightings"] = self._safe_int(values[i])
                elif header == "sightings%":
                    # Convert percentage to float (remove % and divide by 100)
                    pct_str = values[i].replace('%', '')
                    record["SightingRate"] = self._safe_float(pct_str)
    
    def _parse_measurement_sensors_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse events with measurements from N sensors"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                # Extract sensor number from header
                if "sensor" in header.lower():
                    sensor_match = re.search(r'(\d+)\s+sensor', header)
                    if sensor_match:
                        sensor_num = sensor_match.group(1)
                        key = f"EventsWithMeasFrom{sensor_num}Sensors"
                        record[key] = self._safe_int(values[i])
    
    def _parse_angle_sensors_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse events with angles from N sensors"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                # Extract sensor number from header
                sensor_match = re.search(r'(\d+)\s+sensor', header)
                if sensor_match:
                    sensor_num = sensor_match.group(1)
                    key = f"EventsWithAnglesFrom{sensor_num}Sensors"
                    record[key] = self._safe_int(values[i])
    
    def _parse_tdoa_sensors_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse events with TDOAs from N sensors"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                # Extract sensor number from header
                sensor_match = re.search(r'(\d+)\s+sensor', header)
                if sensor_match:
                    sensor_num = sensor_match.group(1)
                    key = f"EventsWithTdoasFrom{sensor_num}Sensors"
                    record[key] = self._safe_int(values[i])
    
    def _parse_threshold_metrics_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse threshold-based metrics (outages, jumps, etc.)"""
        metric_mapping = {
            "no sightings for at least 3s": "NoSightingsForAtLeast3s",
            "no sightings for at least 5s": "NoSightingsForAtLeast5s", 
            "no sightings for at least 10s": "NoSightingsForAtLeast10s",
            "jumps further than 2m in x": "JumpsFurtherThan2mInX",
            "jumps further than 3m in x": "JumpsFurtherThan3mInX",
            "jumps further than 5m in x": "JumpsFurtherThan5mInX",
            "jumps further than 2m in y": "JumpsFurtherThan2mInY",
            "jumps further than 3m in y": "JumpsFurtherThan3mInY",
            "jumps further than 5m in y": "JumpsFurtherThan5mInY",
            "jumps further than 4m in x in 30s": "JumpsFurtherThan4mInXIn30s",
            "jumps further than 2m": "JumpsFurtherThan2m",
            "jumps further than 3m": "JumpsFurtherThan3m",
            "jumps further than 5m": "JumpsFurtherThan5m"
        }
        
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                header_lower = header.lower()
                # Find the most specific match first (longer strings first)
                matched = False
                for metric_key in sorted(metric_mapping.keys(), key=len, reverse=True):
                    if metric_key in header_lower:
                        model_key = metric_mapping[metric_key]
                        record[model_key] = self._safe_int(values[i])
                        matched = True
                        break
    
    def _parse_resets_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse reset information"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                if "Successful Resets" in header:
                    # Note: This doesn't directly map to our model, but we store it for completeness
                    record["SuccessfulResets"] = self._safe_int(values[i])
    
    def _parse_additional_metrics_to_record(self, record: Dict[str, Any], headers: List[str], values: List[str]):
        """Parse additional metrics: sequence issues, delays, shutdowns"""
        for i, header in enumerate(headers[1:], 1):  # Skip Tag ID
            if i < len(values):
                header_lower = header.lower()
                if "measurement delayed" in header_lower:
                    record["MeasurementDelayed"] = self._safe_int(values[i])
                elif "tag shutdowns" in header_lower:
                    record["TagShutdowns"] = self._safe_int(values[i])
    
    def _safe_int(self, value: str) -> int:
        """Safely convert string to int, return 0 if conversion fails"""
        try:
            return int(value.strip()) if value.strip() else 0
        except (ValueError, AttributeError):
            return 0
    
    def _safe_float(self, value: str) -> float:
        """Safely convert string to float, return 0.0 if conversion fails"""
        try:
            return float(value.strip()) if value.strip() else 0.0
        except (ValueError, AttributeError):
            return 0.0
    
    def _handle_missing_data_sections(self, record: Dict[str, Any]) -> Dict[str, Any]:
        """
        Handle missing data sections gracefully by setting default values.
        
        Args:
            record: Device record dictionary
            
        Returns:
            Updated record with default values for missing sections
        """
        # Default values for missing metrics (requirement 4.1)
        default_values = {
            'Events': 0,
            'Sightings': 0,
            'SightingRate': 0.0,
            'EventsWithMeasFrom1Sensors': 0,
            'EventsWithMeasFrom2Sensors': 0,
            'EventsWithMeasFrom3Sensors': 0,
            'EventsWithMeasFrom4Sensors': 0,
            'EventsWithAnglesFrom1Sensors': 0,
            'EventsWithAnglesFrom2Sensors': 0,
            'EventsWithAnglesFrom3Sensors': 0,
            'EventsWithAnglesFrom4Sensors': 0,
            'EventsWithTdoasFrom1Sensors': 0,
            'EventsWithTdoasFrom2Sensors': 0,
            'EventsWithTdoasFrom3Sensors': 0,
            'EventsWithTdoasFrom4Sensors': 0,
            'NoSightingsFor1s': 0,
            'NoSightingsFor2s': 0,
            'NoSightingsFor5s': 0,
            'NoSightingsFor10s': 0,
            'NoSightingsFor30s': 0,
            'NoSightingsFor60s': 0,
            'SuccessfulResets': 0,
            'SequenceIdOutOfOrder': 0,
            'MeasurementDelayed': 0,
            'TagShutdowns': 0
        }
        
        # Set default values for missing fields
        for key, default_value in default_values.items():
            if key not in record or record[key] is None:
                record[key] = default_value
                logger.debug(f"Set default value {default_value} for missing field {key}")
        
        # Validate critical sections (requirement 4.4)
        critical_fields = ['TagID', 'Date', 'Time', 'LocationCell']
        for field in critical_fields:
            if field not in record or record[field] is None or record[field] == "unknown":
                logger.error(f"Critical field {field} is missing or invalid in record")
                raise CSVParseError(f"Critical field {field} is missing or invalid. Cannot process device record.")
        
        return record

    def _create_device_data_from_record(self, record: Dict[str, Any]) -> DeviceData:
        """Create a DeviceData object from a parsed record"""
        
        # Set default values for all required fields
        device_data_dict = {
            "TagID": record.get("TagID", ""),
            "Date": record.get("Date", ""),
            "Time": record.get("Time", ""),
            "LocationCell": record.get("LocationCell", "unknown"),
            "Events": record.get("Events", 0),
            "Sightings": record.get("Sightings", 0),
            "SightingRate": record.get("SightingRate", 0.0),
            "EventsWithMeasFrom1Sensors": record.get("EventsWithMeasFrom1Sensors", 0),
            "EventsWithMeasFrom2Sensors": record.get("EventsWithMeasFrom2Sensors", 0),
            "EventsWithMeasFrom3Sensors": record.get("EventsWithMeasFrom3Sensors", 0),
            "EventsWithMeasFrom4Sensors": record.get("EventsWithMeasFrom4Sensors", 0),
            "EventsWithMeasFrom5Sensors": record.get("EventsWithMeasFrom5Sensors", 0),
            "EventsWithMeasFrom6Sensors": record.get("EventsWithMeasFrom6Sensors", 0),
            "EventsWithMeasFrom7Sensors": record.get("EventsWithMeasFrom7Sensors", 0),
            "EventsWithMeasFrom8Sensors": record.get("EventsWithMeasFrom8Sensors", 0),
            "EventsWithAnglesFrom0Sensors": record.get("EventsWithAnglesFrom0Sensors", 0),
            "EventsWithAnglesFrom1Sensors": record.get("EventsWithAnglesFrom1Sensors", 0),
            "EventsWithAnglesFrom2Sensors": record.get("EventsWithAnglesFrom2Sensors", 0),
            "EventsWithAnglesFrom3Sensors": record.get("EventsWithAnglesFrom3Sensors", 0),
            "EventsWithAnglesFrom4Sensors": record.get("EventsWithAnglesFrom4Sensors", 0),
            "EventsWithAnglesFrom5Sensors": record.get("EventsWithAnglesFrom5Sensors", 0),
            "EventsWithAnglesFrom6Sensors": record.get("EventsWithAnglesFrom6Sensors", 0),
            "EventsWithAnglesFrom7Sensors": record.get("EventsWithAnglesFrom7Sensors", 0),
            "EventsWithAnglesFrom8Sensors": record.get("EventsWithAnglesFrom8Sensors", 0),
            "EventsWithTdoasFrom1Sensors": record.get("EventsWithTdoasFrom1Sensors", 0),
            "EventsWithTdoasFrom2Sensors": record.get("EventsWithTdoasFrom2Sensors", 0),
            "EventsWithTdoasFrom3Sensors": record.get("EventsWithTdoasFrom3Sensors", 0),
            "EventsWithTdoasFrom4Sensors": record.get("EventsWithTdoasFrom4Sensors", 0),
            "EventsWithTdoasFrom5Sensors": record.get("EventsWithTdoasFrom5Sensors", 0),
            "EventsWithTdoasFrom6Sensors": record.get("EventsWithTdoasFrom6Sensors", 0),
            "EventsWithTdoasFrom7Sensors": record.get("EventsWithTdoasFrom7Sensors", 0),
            "EventsWithTdoasFrom8Sensors": record.get("EventsWithTdoasFrom8Sensors", 0),
            "MeasurementDelayed": record.get("MeasurementDelayed", 0),
            "TagShutdowns": record.get("TagShutdowns", 0),
            "NoSightingsForAtLeast3s": record.get("NoSightingsForAtLeast3s", 0),
            "NoSightingsForAtLeast5s": record.get("NoSightingsForAtLeast5s", 0),
            "NoSightingsForAtLeast10s": record.get("NoSightingsForAtLeast10s", 0),
            "JumpsFurtherThan2m": record.get("JumpsFurtherThan2m", 0),
            "JumpsFurtherThan3m": record.get("JumpsFurtherThan3m", 0),
            "JumpsFurtherThan5m": record.get("JumpsFurtherThan5m", 0),
            "JumpsFurtherThan2mInX": record.get("JumpsFurtherThan2mInX", 0),
            "JumpsFurtherThan3mInX": record.get("JumpsFurtherThan3mInX", 0),
            "JumpsFurtherThan5mInX": record.get("JumpsFurtherThan5mInX", 0),
            "JumpsFurtherThan2mInY": record.get("JumpsFurtherThan2mInY", 0),
            "JumpsFurtherThan3mInY": record.get("JumpsFurtherThan3mInY", 0),
            "JumpsFurtherThan5mInY": record.get("JumpsFurtherThan5mInY", 0),
            "JumpsFurtherThan4mInXIn30s": record.get("JumpsFurtherThan4mInXIn30s", 0),
            "shift_duration_hours": record.get("shift_duration_hours", None),
        }
        
        return DeviceData(**device_data_dict)

    def _create_device_data(self, tag_id: str, data: Dict[str, Any], date_str: str, time_str: str) -> DeviceData:
        """Create a DeviceData object from parsed data"""
        
        # Set default values for all required fields
        device_data_dict = {
            "TagID": tag_id,
            "Date": data.get("Date", date_str),
            "Time": data.get("Time", time_str),
            "LocationCell": data.get("LocationCell", "unknown"),
            "Events": data.get("Events", 0),
            "Sightings": data.get("Sightings", 0),
            "SightingRate": data.get("SightingRate", 0.0),
            "EventsWithMeasFrom1Sensors": data.get("EventsWithMeasFrom1Sensors", 0),
            "EventsWithMeasFrom2Sensors": data.get("EventsWithMeasFrom2Sensors", 0),
            "EventsWithMeasFrom3Sensors": data.get("EventsWithMeasFrom3Sensors", 0),
            "EventsWithMeasFrom4Sensors": data.get("EventsWithMeasFrom4Sensors", 0),
            "EventsWithMeasFrom5Sensors": data.get("EventsWithMeasFrom5Sensors", 0),
            "EventsWithMeasFrom6Sensors": data.get("EventsWithMeasFrom6Sensors", 0),
            "EventsWithMeasFrom7Sensors": data.get("EventsWithMeasFrom7Sensors", 0),
            "EventsWithMeasFrom8Sensors": data.get("EventsWithMeasFrom8Sensors", 0),
            "EventsWithAnglesFrom0Sensors": data.get("EventsWithAnglesFrom0Sensors", 0),
            "EventsWithAnglesFrom1Sensors": data.get("EventsWithAnglesFrom1Sensors", 0),
            "EventsWithAnglesFrom2Sensors": data.get("EventsWithAnglesFrom2Sensors", 0),
            "EventsWithAnglesFrom3Sensors": data.get("EventsWithAnglesFrom3Sensors", 0),
            "EventsWithAnglesFrom4Sensors": data.get("EventsWithAnglesFrom4Sensors", 0),
            "EventsWithAnglesFrom5Sensors": data.get("EventsWithAnglesFrom5Sensors", 0),
            "EventsWithAnglesFrom6Sensors": data.get("EventsWithAnglesFrom6Sensors", 0),
            "EventsWithAnglesFrom7Sensors": data.get("EventsWithAnglesFrom7Sensors", 0),
            "EventsWithAnglesFrom8Sensors": data.get("EventsWithAnglesFrom8Sensors", 0),
            "EventsWithTdoasFrom1Sensors": data.get("EventsWithTdoasFrom1Sensors", 0),
            "EventsWithTdoasFrom2Sensors": data.get("EventsWithTdoasFrom2Sensors", 0),
            "EventsWithTdoasFrom3Sensors": data.get("EventsWithTdoasFrom3Sensors", 0),
            "EventsWithTdoasFrom4Sensors": data.get("EventsWithTdoasFrom4Sensors", 0),
            "EventsWithTdoasFrom5Sensors": data.get("EventsWithTdoasFrom5Sensors", 0),
            "EventsWithTdoasFrom6Sensors": data.get("EventsWithTdoasFrom6Sensors", 0),
            "EventsWithTdoasFrom7Sensors": data.get("EventsWithTdoasFrom7Sensors", 0),
            "EventsWithTdoasFrom8Sensors": data.get("EventsWithTdoasFrom8Sensors", 0),
            "MeasurementDelayed": data.get("MeasurementDelayed", 0),
            "TagShutdowns": data.get("TagShutdowns", 0),
            "NoSightingsForAtLeast3s": data.get("NoSightingsForAtLeast3s", 0),
            "NoSightingsForAtLeast5s": data.get("NoSightingsForAtLeast5s", 0),
            "NoSightingsForAtLeast10s": data.get("NoSightingsForAtLeast10s", 0),
            "JumpsFurtherThan2m": data.get("JumpsFurtherThan2m", 0),
            "JumpsFurtherThan3m": data.get("JumpsFurtherThan3m", 0),
            "JumpsFurtherThan5m": data.get("JumpsFurtherThan5m", 0),
            "JumpsFurtherThan2mInX": data.get("JumpsFurtherThan2mInX", 0),
            "JumpsFurtherThan3mInX": data.get("JumpsFurtherThan3mInX", 0),
            "JumpsFurtherThan5mInX": data.get("JumpsFurtherThan5mInX", 0),
            "JumpsFurtherThan2mInY": data.get("JumpsFurtherThan2mInY", 0),
            "JumpsFurtherThan3mInY": data.get("JumpsFurtherThan3mInY", 0),
            "JumpsFurtherThan5mInY": data.get("JumpsFurtherThan5mInY", 0),
            "JumpsFurtherThan4mInXIn30s": data.get("JumpsFurtherThan4mInXIn30s", 0),
        }
        
        return DeviceData(**device_data_dict)


def validate_csv_file(file_path: str) -> bool:
    """
    Validate that a file is a properly formatted .ubievents CSV file.
    
    Args:
        file_path: Path to the file to validate
        
    Returns:
        True if file is valid .ubievents format, False otherwise
    """
    try:
        # Check file extension
        if not file_path.lower().endswith('.csv'):
            return False
        
        # Check if file exists and is readable
        path = Path(file_path)
        if not path.exists() or not path.is_file():
            return False
        
        # Read first line to check for .ubievents format
        with open(file_path, 'r', encoding='utf-8') as file:
            first_line = file.readline().strip()
        
        # Check if first line contains .ubievents
        return '.ubievents' in first_line
        
    except Exception as e:
        logger.error(f"Error validating CSV file {file_path}: {str(e)}")
        return False