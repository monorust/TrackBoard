"""
Database management system for RTLS Analytics Dashboard
Handles file-based database storage for multiple clients
"""
import os
import json
import csv
import shutil
from typing import Dict, List, Optional, Any
from datetime import datetime
from pathlib import Path
import pandas as pd

from .models import DeviceData, ReportData, DeviceMapping


class DatabaseManager:
    """Manages file-based databases for client data storage"""
    
    def __init__(self, base_path: str = "database"):
        self.base_path = Path(base_path)
        try:
            self.base_path.mkdir(exist_ok=True)
            print(f"Database base directory created/verified: {self.base_path.absolute()}")
        except Exception as e:
            print(f"Failed to create database base directory: {str(e)}")
            raise
    
    @staticmethod
    def get_default_parameters() -> Dict[str, float]:
        """Get default parameter values that match the frontend defaults"""
        return {
            "EventRate": 95.0,
            "AvgSensorRecUWB": 2.5,
            "SightingRate": 95.0,
            "AvgAOA": 2.0,
            "AvgTDOA": 1.0,
            "GreaterThan5Secs": 4,
            "GreaterThan10Secs": 0,
            "GreaterThan3mInX": 8,
            "GreaterThan5mInX": 0,
            "GreaterThan3mInY": 8,
            "GreaterThan5mInY": 0,
            "JumpsBackAndForth": 0
        }
    
    def create_database(self, db_name: str, shift_duration: float) -> Dict[str, Any]:
        """Create a new database directory with initial structure"""
        db_path = self.base_path / db_name
        
        if db_path.exists():
            raise ValueError(f"Database '{db_name}' already exists")
        
        # Create database directory
        try:
            db_path.mkdir(parents=True, exist_ok=False)
        except Exception as e:
            raise ValueError(f"Failed to create database directory: {str(e)}")
        
        # Create metadata file
        metadata = {
            "name": db_name,
            "created_at": datetime.now().isoformat(),
            "shift_duration": shift_duration,
            "last_updated": datetime.now().isoformat(),
            "days_processed": 0,
            "processed_files": [],  # Track file processing history
            "next_file_index": 0    # Auto-incrementing file index
        }
        
        with open(db_path / "metadata.json", "w") as f:
            json.dump(metadata, f, indent=2)
        
        # Create empty CSV files for data storage (no mapping file - user must provide)
        try:
            self._create_empty_csv(db_path / "raw_data.csv", self._get_raw_data_headers())
            self._create_empty_csv(db_path / "report_data.csv", self._get_report_data_headers())
            # Note: mapping.csv is not created - user must upload their own mapping file
        except Exception as e:
            # Clean up if CSV creation fails
            if db_path.exists():
                shutil.rmtree(db_path)
            raise ValueError(f"Failed to create database files: {str(e)}")
        
        # Create parameters file with realistic default values (matching frontend defaults)
        default_parameters = self.get_default_parameters()
        
        try:
            with open(db_path / "parameters.json", "w") as f:
                json.dump(default_parameters, f, indent=2)
        except Exception as e:
            # Clean up if parameters creation fails
            if db_path.exists():
                shutil.rmtree(db_path)
            raise ValueError(f"Failed to create parameters file: {str(e)}")
        
        return metadata
    
    def list_databases(self) -> List[Dict[str, Any]]:
        """List all available databases"""
        databases = []
        
        for db_dir in self.base_path.iterdir():
            if db_dir.is_dir():
                metadata_file = db_dir / "metadata.json"
                if metadata_file.exists():
                    try:
                        with open(metadata_file, "r") as f:
                            metadata = json.load(f)
                        
                        # Update days_processed if it's not accurate
                        calculated_days = self._calculate_days_processed(db_dir.name)
                        if metadata.get("days_processed", 0) != calculated_days:
                            metadata["days_processed"] = calculated_days
                            with open(metadata_file, "w") as f:
                                json.dump(metadata, f, indent=2)
                        
                        databases.append(metadata)
                    except (json.JSONDecodeError, KeyError):
                        # Skip corrupted metadata files
                        continue
        
        return sorted(databases, key=lambda x: x.get("created_at", ""))
    
    def load_database(self, db_name: str) -> Dict[str, Any]:
        """Load database metadata and verify structure"""
        db_path = self.base_path / db_name
        
        if not db_path.exists():
            raise ValueError(f"Database '{db_name}' does not exist")
        
        metadata_file = db_path / "metadata.json"
        if not metadata_file.exists():
            raise ValueError(f"Database '{db_name}' is corrupted (missing metadata)")
        
        with open(metadata_file, "r") as f:
            metadata = json.load(f)
        
        # Verify required files exist (mapping.csv is optional - user uploads it)
        required_files = ["raw_data.csv", "report_data.csv", "parameters.json"]
        for file_name in required_files:
            if not (db_path / file_name).exists():
                raise ValueError(f"Database '{db_name}' is corrupted (missing {file_name})")
        
        # Update days_processed if it's not accurate
        calculated_days = self._calculate_days_processed(db_name)
        if metadata.get("days_processed", 0) != calculated_days:
            metadata["days_processed"] = calculated_days
            with open(metadata_file, "w") as f:
                json.dump(metadata, f, indent=2)
        
        return metadata
    
    def delete_database(self, db_name: str) -> bool:
        """Delete a database and all its files"""
        db_path = self.base_path / db_name
        
        if not db_path.exists():
            return False
        
        shutil.rmtree(db_path)
        return True
    
    def get_database_path(self, db_name: str) -> Path:
        """Get the path to a database directory"""
        return self.base_path / db_name
    
    def append_raw_data(self, db_name: str, new_data: List[DeviceData], file_index: int) -> None:
        """Append new raw data to the database with file index tracking"""
        db_path = self.get_database_path(db_name)
        raw_data_file = db_path / "raw_data.csv"
        
        # Convert to DataFrame and add file_index column
        new_df = pd.DataFrame([data.dict() for data in new_data])
        new_df['file_index'] = file_index
        
        if raw_data_file.exists() and raw_data_file.stat().st_size > 0:  # File has content
            existing_df = pd.read_csv(raw_data_file)
            combined_df = pd.concat([existing_df, new_df], ignore_index=True)
        else:
            combined_df = new_df
        
        combined_df.to_csv(raw_data_file, index=False)
        self._update_metadata(db_name)
    
    def append_report_data(self, db_name: str, new_data: List[ReportData], file_index: int) -> None:
        """Append new report data to the database with file index tracking"""
        db_path = self.get_database_path(db_name)
        report_data_file = db_path / "report_data.csv"
        
        # Convert to DataFrame and add file_index column
        new_df = pd.DataFrame([data.dict() for data in new_data])
        new_df['file_index'] = file_index
        
        # Add empty comment column if it doesn't exist
        if 'comment' not in new_df.columns:
            new_df['comment'] = ''
        
        if report_data_file.exists() and report_data_file.stat().st_size > 0:  # File has content
            existing_df = pd.read_csv(report_data_file)
            
            # Ensure comment column exists in existing data
            if 'comment' not in existing_df.columns:
                existing_df['comment'] = ''
            
            combined_df = pd.concat([existing_df, new_df], ignore_index=True)
        else:
            combined_df = new_df
        
        # Handle NaN values before saving
        combined_df = combined_df.fillna('')
        
        combined_df.to_csv(report_data_file, index=False)
        self._update_metadata(db_name)
    
    def update_mapping(self, db_name: str, mappings: List[DeviceMapping]) -> None:
        """Update the mapping file for the database"""
        db_path = self.get_database_path(db_name)
        mapping_file = db_path / "mapping.csv"
        
        # Write new mappings (replace existing)
        with open(mapping_file, "w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["Name", "Tag-ID"])
            for mapping in mappings:
                writer.writerow([mapping.device_id, mapping.tag_id])
        
        self._update_metadata(db_name)
    
    def update_parameters(self, db_name: str, parameters: Dict[str, float]) -> None:
        """Update the parameters for the database"""
        db_path = self.get_database_path(db_name)
        parameters_file = db_path / "parameters.json"
        
        with open(parameters_file, "w") as f:
            json.dump(parameters, f, indent=2)
        
        self._update_metadata(db_name)
    
    def get_raw_data(self, db_name: str) -> List[Dict[str, Any]]:
        """Get raw data from the database"""
        db_path = self.get_database_path(db_name)
        raw_data_file = db_path / "raw_data.csv"
        
        if not raw_data_file.exists() or raw_data_file.stat().st_size == 0:
            return []
        
        df = pd.read_csv(raw_data_file)
        return df.to_dict('records')
    
    def get_report_data(self, db_name: str) -> List[Dict[str, Any]]:
        """Get report data from the database"""
        db_path = self.get_database_path(db_name)
        report_data_file = db_path / "report_data.csv"
        
        if not report_data_file.exists() or report_data_file.stat().st_size == 0:
            return []
        
        try:
            # Read CSV with keep_default_na=False to prevent empty strings from becoming NaN
            df = pd.read_csv(report_data_file, keep_default_na=False, na_values=['nan', 'NaN', 'null', 'NULL'])
            
            # Replace any remaining NaN values with appropriate defaults
            df = df.fillna('')
            
            # Convert to records
            records = df.to_dict('records')
            
            # Final safety check - ensure no NaN values in the output
            import math
            cleaned_records = []
            for record in records:
                cleaned_record = {}
                for key, value in record.items():
                    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
                        cleaned_record[key] = 0 if key != 'comment' else ''
                    elif pd.isna(value):
                        cleaned_record[key] = 0 if key != 'comment' else ''
                    else:
                        cleaned_record[key] = value
                cleaned_records.append(cleaned_record)
            
            return cleaned_records
            
        except Exception as e:
            print(f"Error reading report data for {db_name}: {e}")
            return []
    
    def get_mappings(self, db_name: str) -> List[DeviceMapping]:
        """Get device mappings from the database"""
        db_path = self.get_database_path(db_name)
        
        # Get the current mapping file
        current_mapping_file = self.get_current_mapping_filename(db_name)
        
        if not current_mapping_file:
            return []
        
        mapping_file = db_path / current_mapping_file
        mappings = []
        
        # Return empty list if mapping file doesn't exist
        if not mapping_file.exists():
            return mappings
        
        try:
            with open(mapping_file, "r") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    if row.get("Name") and row.get("Tag-ID"):
                        mappings.append(DeviceMapping(
                            device_id=row["Name"],
                            tag_id=row["Tag-ID"]
                        ))
        except Exception as e:
            print(f"Error reading mapping file: {str(e)}")
            # Return empty list if there's an error reading the file
            return []
        
        return mappings
    
    def get_current_mapping_filename(self, db_name: str) -> str | None:
        """Get the filename of the current mapping file"""
        db_path = self.get_database_path(db_name)
        
        # Look for CSV files in the database directory (excluding raw_data.csv and report_data.csv)
        for file_path in db_path.glob("*.csv"):
            if file_path.name not in ["raw_data.csv", "report_data.csv"]:
                return file_path.name
        
        return None
    
    def delete_current_mapping(self, db_name: str) -> bool:
        """Delete the current mapping file from the database"""
        db_path = self.get_database_path(db_name)
        
        # Get current mapping file
        current_mapping_file = self.get_current_mapping_filename(db_name)
        if not current_mapping_file:
            return False  # No mapping file to delete
        
        # Delete the mapping file
        mapping_file_path = db_path / current_mapping_file
        if mapping_file_path.exists():
            try:
                mapping_file_path.unlink()
                print(f"Deleted mapping file: {current_mapping_file}")
                self._update_metadata(db_name)
                return True
            except Exception as e:
                print(f"Error deleting mapping file {current_mapping_file}: {e}")
                return False
        
        return False
    
    def process_mapping_upload(self, db_name: str, content_str: str, original_filename: str) -> Dict[str, Any]:
        """Process uploaded mapping file and create simplified mapping CSV"""
        import io
        
        db_path = self.get_database_path(db_name)
        
        # Get reference to old mapping file but don't delete it yet
        old_mapping_file = self.get_current_mapping_filename(db_name)
        old_file_path = None
        if old_mapping_file:
            old_file_path = db_path / old_mapping_file
        
        # Parse the uploaded CSV content
        valid_mappings = []
        total_rows = 0
        invalid_rows = 0
        
        try:
            # Use semicolon delimiter as shown in the example file
            reader = csv.DictReader(io.StringIO(content_str), delimiter=';')
            
            # Check if required columns exist
            if not reader.fieldnames:
                raise ValueError("CSV file appears to be empty or invalid")
            
            # Clean up field names (remove BOM, quotes and whitespace)
            cleaned_fieldnames = []
            for field in reader.fieldnames:
                if field:
                    # Remove BOM character first if present
                    clean_field = field
                    if clean_field.startswith('\ufeff'):
                        clean_field = clean_field[1:]
                    
                    # Remove quotes and whitespace
                    clean_field = clean_field.strip().strip('"').strip()
                    cleaned_fieldnames.append(clean_field)
            
            print(f"CSV columns found: {cleaned_fieldnames}")
            
            if 'Name' not in cleaned_fieldnames or 'Tag-ID' not in cleaned_fieldnames:
                raise ValueError(f"CSV must contain 'Name' and 'Tag-ID' columns.")
            
            # Process each row
            for row_num, row in enumerate(reader, start=2):  # Start at 2 because of header
                total_rows += 1
                try:
                    # Clean up the row data
                    cleaned_row = {}
                    for key, value in row.items():
                        if key:
                            # Clean key
                            clean_key = key
                            if clean_key.startswith('\ufeff'):
                                clean_key = clean_key[1:]
                            clean_key = clean_key.strip().strip('"').strip()
                            
                            # Clean value
                            clean_value = value.strip('"').strip() if value else ""
                            cleaned_row[clean_key] = clean_value
                    
                    device_name = cleaned_row.get('Name', '').strip()
                    tag_id = cleaned_row.get('Tag-ID', '').strip()
                    
                    # Only include rows with both Name and Tag-ID
                    if device_name and tag_id:
                        valid_mappings.append({
                            'Name': device_name,
                            'Tag-ID': tag_id
                        })
                    else:
                        invalid_rows += 1
                        
                except Exception as e:
                    print(f"Error processing row {row_num}: {e}")
                    invalid_rows += 1
                    continue
            
            # Validation successful - now safe to delete old mapping file
            if old_file_path and old_file_path.exists() and old_file_path.name != original_filename:
                try:
                    old_file_path.unlink()  # Delete the old mapping file
                    print(f"Deleted old mapping file: {old_mapping_file}")
                except Exception as e:
                    print(f"Warning: Could not delete old mapping file {old_mapping_file}: {e}")
            
            # Create simplified mapping CSV with the same name as uploaded file
            mapping_file = db_path / original_filename
            with open(mapping_file, "w", newline="", encoding='utf-8') as f:
                writer = csv.writer(f)
                # Write header
                writer.writerow(["Name", "Tag-ID"])
                
                # Write valid mappings
                for mapping in valid_mappings:
                    writer.writerow([mapping['Name'], mapping['Tag-ID']])
            

            
            # Update database metadata
            self._update_metadata(db_name)
            
            return {
                "total_rows": total_rows,
                "valid_mappings": len(valid_mappings),
                "invalid_mappings": invalid_rows,
                "original_filename": original_filename
            }
            
        except Exception as e:
            raise ValueError(f"Failed to process mapping file.")
    
    def get_parameters(self, db_name: str) -> Dict[str, float]:
        """Get parameters from the database"""
        db_path = self.get_database_path(db_name)
        parameters_file = db_path / "parameters.json"
        
        with open(parameters_file, "r") as f:
            return json.load(f)
    
    def _create_empty_csv(self, file_path: Path, headers: List[str]) -> None:
        """Create an empty CSV file with headers"""
        with open(file_path, "w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(headers)
    
    def _update_metadata(self, db_name: str) -> None:
        """Update the last_updated timestamp in metadata"""
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        with open(metadata_file, "r") as f:
            metadata = json.load(f)
        
        metadata["last_updated"] = datetime.now().isoformat()
        
        with open(metadata_file, "w") as f:
            json.dump(metadata, f, indent=2)
    
    def _get_raw_data_headers(self) -> List[str]:
        """Get headers for raw data CSV"""
        return [
            "TagID", "Date", "Time", "Events", "Sightings", "SightingRate",
            "EventsWithMeasFrom1Sensors", "EventsWithMeasFrom2Sensors", "EventsWithMeasFrom3Sensors",
            "EventsWithMeasFrom4Sensors", "EventsWithMeasFrom5Sensors", "EventsWithMeasFrom6Sensors",
            "EventsWithMeasFrom7Sensors", "EventsWithMeasFrom8Sensors", "EventsWithAnglesFrom0Sensors",
            "EventsWithAnglesFrom1Sensors", "EventsWithAnglesFrom2Sensors", "EventsWithAnglesFrom3Sensors",
            "EventsWithAnglesFrom4Sensors", "EventsWithAnglesFrom5Sensors", "EventsWithAnglesFrom6Sensors",
            "EventsWithAnglesFrom7Sensors", "EventsWithAnglesFrom8Sensors", "EventsWithTdoasFrom1Sensors",
            "EventsWithTdoasFrom2Sensors", "EventsWithTdoasFrom3Sensors", "EventsWithTdoasFrom4Sensors",
            "EventsWithTdoasFrom5Sensors", "EventsWithTdoasFrom6Sensors", "EventsWithTdoasFrom7Sensors",
            "EventsWithTdoasFrom8Sensors", "MeasurementDelayed", "TagShutdowns", "NoSightingsForAtLeast3s",
            "NoSightingsForAtLeast5s", "NoSightingsForAtLeast10s", "JumpsFurtherThan2m", "JumpsFurtherThan3m",
            "JumpsFurtherThan5m", "JumpsFurtherThan2mInX", "JumpsFurtherThan3mInX", "JumpsFurtherThan5mInX",
            "JumpsFurtherThan2mInY", "JumpsFurtherThan3mInY", "JumpsFurtherThan5mInY", "JumpsFurtherThan4mInXIn30s",
            "shift_duration_hours", "file_index"
        ]
    
    def add_processed_file(self, db_name: str, filename: str, file_size: int, records_count: int) -> int:
        """Add a processed file to the database history and return the assigned file index"""
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        with open(metadata_file, "r") as f:
            metadata = json.load(f)
        
        # Get next file index
        file_index = metadata.get("next_file_index", 0)
        
        # Add file to history
        file_record = {
            "file_index": file_index,
            "filename": filename,
            "file_size": file_size,
            "records_count": records_count,
            "processed_at": datetime.now().isoformat()
        }
        
        if "processed_files" not in metadata:
            metadata["processed_files"] = []
        
        metadata["processed_files"].append(file_record)
        metadata["next_file_index"] = file_index + 1
        metadata["last_updated"] = datetime.now().isoformat()
        
        # Update days_processed count
        metadata["days_processed"] = self._calculate_days_processed(db_name)
        
        with open(metadata_file, "w") as f:
            json.dump(metadata, f, indent=2)
        
        return file_index
    
    def add_processed_file_if_not_exists(self, db_name: str, filename: str, file_size: int, records_count: int) -> tuple[int, bool]:
        """
        Atomically check if file exists and add it if it doesn't.
        Returns (file_index, was_added) where was_added is True if file was newly added.
        """
        try:
            import fcntl
            return self._add_processed_file_with_lock(db_name, filename, file_size, records_count)
        except ImportError:
            # Fallback for systems without fcntl (like Windows)
            return self._add_processed_file_fallback(db_name, filename, file_size, records_count)
    
    def _add_processed_file_with_lock(self, db_name: str, filename: str, file_size: int, records_count: int) -> tuple[int, bool]:
        """Add processed file with file locking (Unix/Linux systems)"""
        import fcntl
        
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        # Use file locking to ensure atomic check-and-add
        with open(metadata_file, "r+") as f:
            try:
                # Lock the file to prevent race conditions
                fcntl.flock(f.fileno(), fcntl.LOCK_EX)
                
                # Read current metadata
                f.seek(0)
                metadata = json.load(f)
                
                # Check if file already exists
                processed_files = metadata.get("processed_files", [])
                for file_record in processed_files:
                    if file_record["filename"] == filename:
                        # File already exists, return its index
                        return file_record["file_index"], False
                
                # File doesn't exist, add it
                file_index = metadata.get("next_file_index", 0)
                
                file_record = {
                    "file_index": file_index,
                    "filename": filename,
                    "file_size": file_size,
                    "records_count": records_count,
                    "processed_at": datetime.now().isoformat()
                }
                
                if "processed_files" not in metadata:
                    metadata["processed_files"] = []
                
                metadata["processed_files"].append(file_record)
                metadata["next_file_index"] = file_index + 1
                metadata["last_updated"] = datetime.now().isoformat()
                
                # Update days_processed count
                metadata["days_processed"] = self._calculate_days_processed(db_name)
                
                # Write updated metadata
                f.seek(0)
                f.truncate()
                json.dump(metadata, f, indent=2)
                
                return file_index, True
                
            finally:
                # Release the lock
                fcntl.flock(f.fileno(), fcntl.LOCK_UN)
    
    def _add_processed_file_fallback(self, db_name: str, filename: str, file_size: int, records_count: int) -> tuple[int, bool]:
        """Fallback method for systems without fcntl support"""
        import time
        import random
        
        # Add small random delay to reduce race condition likelihood
        time.sleep(random.uniform(0.01, 0.05))
        
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        # Read-check-write pattern with retry logic for better concurrency handling
        max_retries = 3
        for attempt in range(max_retries):
            try:
                with open(metadata_file, "r") as f:
                    metadata = json.load(f)
                
                # Check if file already exists
                processed_files = metadata.get("processed_files", [])
                for file_record in processed_files:
                    if file_record["filename"] == filename:
                        return file_record["file_index"], False
                
                # File doesn't exist, add it
                file_index = metadata.get("next_file_index", 0)
                
                file_record = {
                    "file_index": file_index,
                    "filename": filename,
                    "file_size": file_size,
                    "records_count": records_count,
                    "processed_at": datetime.now().isoformat()
                }
                
                if "processed_files" not in metadata:
                    metadata["processed_files"] = []
                
                metadata["processed_files"].append(file_record)
                metadata["next_file_index"] = file_index + 1
                metadata["last_updated"] = datetime.now().isoformat()
                
                # Update days_processed count
                metadata["days_processed"] = self._calculate_days_processed(db_name)
                
                # Try to write the file
                with open(metadata_file, "w") as f:
                    json.dump(metadata, f, indent=2)
                
                return file_index, True
                
            except (json.JSONDecodeError, FileNotFoundError, PermissionError) as e:
                if attempt < max_retries - 1:
                    # Wait a bit longer before retrying
                    time.sleep(random.uniform(0.1, 0.3))
                    continue
                else:
                    raise ValueError(f"Failed to update database metadata after {max_retries} attempts: {str(e)}")
        
        # This should never be reached, but just in case
        raise ValueError("Unexpected error in file processing")
    
    def get_processed_files(self, db_name: str) -> List[Dict[str, Any]]:
        """Get the list of processed files for a database"""
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        with open(metadata_file, "r") as f:
            metadata = json.load(f)
        
        return metadata.get("processed_files", [])
    
    def is_filename_already_processed(self, db_name: str, filename: str) -> bool:
        """Check if a filename has already been processed in this database"""
        processed_files = self.get_processed_files(db_name)
        return any(file_record["filename"] == filename for file_record in processed_files)
    
    def find_potential_duplicate_files(self, db_name: str, filename: str, file_size: int, records_count: int) -> List[Dict[str, Any]]:
        """
        Find potential duplicate files based on filename, size, and record count.
        This helps identify files that might be duplicates even with different names.
        """
        processed_files = self.get_processed_files(db_name)
        potential_duplicates = []
        
        for file_record in processed_files:
            # Exact filename match
            if file_record["filename"] == filename:
                potential_duplicates.append({
                    "file_record": file_record,
                    "match_type": "exact_filename",
                    "confidence": "high"
                })
            # Same size and record count (potential duplicate with different name)
            elif (file_record.get("file_size") == file_size and 
                  file_record.get("records_count") == records_count and
                  file_size > 0 and records_count > 0):
                potential_duplicates.append({
                    "file_record": file_record,
                    "match_type": "size_and_records",
                    "confidence": "medium"
                })
        
        return potential_duplicates
    
    def delete_processed_file(self, db_name: str, file_index: int) -> Dict[str, Any]:
        """Delete a processed file and all its associated data"""
        db_path = self.get_database_path(db_name)
        metadata_file = db_path / "metadata.json"
        
        # Load metadata
        with open(metadata_file, "r") as f:
            metadata = json.load(f)
        
        # Find and remove the file from history
        processed_files = metadata.get("processed_files", [])
        file_to_delete = None
        
        for i, file_record in enumerate(processed_files):
            if file_record["file_index"] == file_index:
                file_to_delete = processed_files.pop(i)
                break
        
        if not file_to_delete:
            raise ValueError(f"File with index {file_index} not found in database history")
        
        # Remove data from raw_data.csv
        raw_data_file = db_path / "raw_data.csv"
        raw_records_deleted = 0
        if raw_data_file.exists():
            df = pd.read_csv(raw_data_file)
            if 'file_index' in df.columns:
                initial_count = len(df)
                df = df[df['file_index'] != file_index]
                raw_records_deleted = initial_count - len(df)
                df.to_csv(raw_data_file, index=False)
        
        # Remove data from report_data.csv
        report_data_file = db_path / "report_data.csv"
        report_records_deleted = 0
        if report_data_file.exists():
            df = pd.read_csv(report_data_file)
            if 'file_index' in df.columns:
                initial_count = len(df)
                df = df[df['file_index'] != file_index]
                report_records_deleted = initial_count - len(df)
                df.to_csv(report_data_file, index=False)
        
        # Update metadata
        metadata["processed_files"] = processed_files
        metadata["last_updated"] = datetime.now().isoformat()
        
        # Update days_processed count after deletion
        metadata["days_processed"] = self._calculate_days_processed(db_name)
        
        with open(metadata_file, "w") as f:
            json.dump(metadata, f, indent=2)
        
        return {
            "deleted_file": file_to_delete,
            "raw_records_deleted": raw_records_deleted,
            "report_records_deleted": report_records_deleted
        }
    

    
    def _get_report_data_headers(self) -> List[str]:
        """Get headers for report data CSV"""
        return [
            "TagID", "DeviceID", "Date", "Shift", "EventRate", "AvgSensorRecUWB", "TagShutdowns",
            "SightingRate", "AvgAOA", "AvgTDOA", "Outages", "GreaterThan5Secs", "GreaterThan10Secs",
            "JumpsInX", "GreaterThan3mInX", "GreaterThan5mInX", "JumpsInY", "GreaterThan3mInY",
            "GreaterThan5mInY", "JumpsBackAndForth", "DurationHours", "file_index"
        ]
    
    def _calculate_days_processed(self, db_name: str) -> int:
        """Calculate the number of unique days processed based on report data"""
        try:
            db_path = self.get_database_path(db_name)
            report_data_file = db_path / "report_data.csv"
            
            if not report_data_file.exists() or report_data_file.stat().st_size == 0:
                return 0
            
            df = pd.read_csv(report_data_file)
            
            if df.empty or 'Date' not in df.columns:
                return 0
            
            # Count unique dates
            unique_dates = df['Date'].nunique()
            return unique_dates
            
        except Exception as e:
            print(f"Error calculating days processed for {db_name}: {e}")
            return 0

    def update_report_data(self, db_name: str, report_data: List[Dict[str, Any]]) -> None:
        """Update the entire report data in the database (including comments)"""
        db_path = self.get_database_path(db_name)
        report_data_file = db_path / "report_data.csv"
        
        if not report_data:
            return
        
        # Convert to DataFrame
        df = pd.DataFrame(report_data)
        
        # Replace None values with empty strings for comment column to avoid NaN
        if 'comment' in df.columns:
            df['comment'] = df['comment'].fillna('')
        
        # Save to CSV
        df.to_csv(report_data_file, index=False)
        
        # Update metadata
        self._update_metadata(db_name)


# Global database manager instance
db_manager = DatabaseManager()