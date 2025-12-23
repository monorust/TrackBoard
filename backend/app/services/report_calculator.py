"""
Report Calculator Service for Device Monitoring Dashboard

This service transforms raw device data into formatted report data
with calculated metrics and conditional logic based on duration thresholds.
"""
import logging
from typing import Dict, List, Optional

from ..models import DeviceData, ReportData

logger = logging.getLogger(__name__)


class ReportCalculationError(Exception):
    """Custom exception for report calculation errors"""


class ReportCalculator:
    """
    Calculator for transforming raw device data into report format.
    
    Implements the exact Excel formula logic for calculating report metrics
    including duration-based conditional thresholds for outages and jumps.
    """
    
    def __init__(self):
        self.default_device_mappings = {}
    
    def calculate_report_data(
        self, 
        raw_data: List[DeviceData], 
        device_mappings: Optional[Dict[str, str]] = None,
        report_parameters: Optional[Dict[str, float]] = None
    ) -> List[ReportData]:
        """
        Transform raw device data into report data with enhanced error handling.
        Only processes rows that have valid device mappings.
        
        Args:
            raw_data: List of DeviceData objects from CSV parsing
            device_mappings: Optional TagID to DeviceID mapping (defaults to empty)
            report_parameters: Optional threshold parameters (defaults to standard values)
            
        Returns:
            List of ReportData objects (only for TagIDs with valid device mappings)
            
        Raises:
            ReportCalculationError: If calculation fails
        """
        try:
            # Validate input data
            if not raw_data:
                raise ReportCalculationError("No raw data provided for report calculation")
            
            if not isinstance(raw_data, list):
                raise ReportCalculationError("Raw data must be a list of DeviceData objects")
            
            # Use defaults if not provided
            if device_mappings is None:
                device_mappings = self.default_device_mappings
            
            # Validate parameters
            if not isinstance(device_mappings, dict):
                logger.warning("Invalid device mappings provided, using empty mapping")
                device_mappings = {}
            
            logger.info(f"Starting report calculation for {len(raw_data)} raw data records with {len(device_mappings)} device mappings")
            
            report_data_list = []
            calculation_errors = []
            skipped_unmapped = 0
            
            for i, raw_data_row in enumerate(raw_data):
                try:
                    # Validate individual raw data row
                    if not hasattr(raw_data_row, 'TagID') or not raw_data_row.TagID:
                        calculation_errors.append(f"Record {i}: Missing or empty TagID")
                        continue
                    
                    # Skip rows that don't have device mappings
                    tag_id = raw_data_row.TagID
                    if tag_id not in device_mappings:
                        skipped_unmapped += 1
                        continue
                    
                    report_row = self._calculate_single_report_row(
                        raw_data_row, device_mappings
                    )
                    report_data_list.append(report_row)
                    
                except Exception as e:
                    error_msg = f"Failed to calculate report for record {i} (TagID: {getattr(raw_data_row, 'TagID', 'unknown')}): {str(e)}"
                    calculation_errors.append(error_msg)
                    logger.warning(error_msg)
                    continue
            
            # Log summary of processing
            processed_count = len(report_data_list)
            total_raw_count = len(raw_data)
            
            logger.info(f"Report calculation completed: {processed_count}/{total_raw_count} records processed")
            
            if calculation_errors and len(device_mappings) > 0 and not report_data_list:
                error_summary = "; ".join(calculation_errors[:3])
                raise ReportCalculationError(f"No report data could be calculated. Errors: {error_summary}")
            
            return report_data_list
            
        except ReportCalculationError:
            raise
        except Exception as e:
            logger.error(f"Unexpected error calculating report data: {str(e)}")
            raise ReportCalculationError(f"Failed to calculate report data: {str(e)}")
    
    def _calculate_single_report_row(
        self, 
        raw_data_row: DeviceData, 
        device_mappings: Dict[str, str]
    ) -> ReportData:
        """
        Calculate report data for a single raw data row.
        This method assumes the TagID exists in device_mappings (pre-validated).
        """
        
        # 1. TagID: Direct copy
        tag_id = raw_data_row.TagID
        
        # 2. DeviceID: Lookup from device mapping (guaranteed to exist)
        device_id = device_mappings[tag_id]  # No fallback needed since we pre-filter
        
        # 3. Date: Direct copy
        date = raw_data_row.Date
        
        # 4. LocationCell: Direct copy
        location_cell = raw_data_row.LocationCell
        
        # 5. Shift: Direct copy (Time field contains shift info)
        shift = raw_data_row.Time
        
        # 6. Parse time and calculate duration
        duration_seconds = self._parse_time_duration(raw_data_row.Time)
        duration_hours = duration_seconds / 3600.0
        
        # 7. EventRate: Calculate based on events and duration
        event_rate = self._calculate_event_rate(raw_data_row.Events, duration_seconds)
        
        # 8. AvgSensorRecUWB: Average of sensor measurements
        avg_sensor_rec_uwb = self._calculate_avg_sensor_rec_uwb(raw_data_row)
        
        # 9. TagShutdowns: Direct copy
        tag_shutdowns = raw_data_row.TagShutdowns
        
        # 10. SightingRate: Direct copy
        sighting_rate = raw_data_row.SightingRate
        
        # 11. AvgAOA: Average of angle measurements
        avg_aoa = self._calculate_avg_aoa(raw_data_row)
        
        # 12. AvgTDOA: Average of TDOA measurements
        avg_tdoa = self._calculate_avg_tdoa(raw_data_row)
        
        # 13. Outages: Simplified logic (thresholds now handled in frontend)
        outages = self._calculate_outages(raw_data_row, duration_hours)
        
        # 14-15. Direct copies
        greater_than_5_secs = raw_data_row.NoSightingsForAtLeast5s
        greater_than_10_secs = raw_data_row.NoSightingsForAtLeast10s
        
        # 16. JumpsInX: Simplified logic (thresholds now handled in frontend)
        jumps_in_x = self._calculate_jumps_in_x(raw_data_row, duration_hours)
        
        # 17-18. Direct copies
        greater_than_3m_in_x = raw_data_row.JumpsFurtherThan3mInX
        greater_than_5m_in_x = raw_data_row.JumpsFurtherThan5mInX
        
        # 19. JumpsInY: Simplified logic (thresholds now handled in frontend)
        jumps_in_y = self._calculate_jumps_in_y(raw_data_row, duration_hours)
        
        # 20-22. Direct copies
        greater_than_3m_in_y = raw_data_row.JumpsFurtherThan3mInY
        greater_than_5m_in_y = raw_data_row.JumpsFurtherThan5mInY
        jumps_back_and_forth = raw_data_row.JumpsFurtherThan4mInXIn30s
        
        return ReportData(
            TagID=tag_id,
            DeviceID=device_id,
            Date=date,
            LocationCell=location_cell,
            Shift=shift,
            EventRate=event_rate,
            AvgSensorRecUWB=avg_sensor_rec_uwb,
            TagShutdowns=tag_shutdowns,
            SightingRate=sighting_rate,
            AvgAOA=avg_aoa,
            AvgTDOA=avg_tdoa,
            Outages=outages,
            GreaterThan5Secs=greater_than_5_secs,
            GreaterThan10Secs=greater_than_10_secs,
            JumpsInX=jumps_in_x,
            GreaterThan3mInX=greater_than_3m_in_x,
            GreaterThan5mInX=greater_than_5m_in_x,
            JumpsInY=jumps_in_y,
            GreaterThan3mInY=greater_than_3m_in_y,
            GreaterThan5mInY=greater_than_5m_in_y,
            JumpsBackAndForth=jumps_back_and_forth,
            DurationHours=duration_hours
        )
    
    def _parse_time_duration(self, time_str: str) -> float:
        """
        Parse time string in format "HH:MM-HH:MM" and return duration in seconds.
        
        Args:
            time_str: Time string in format "HH:MM-HH:MM"
            
        Returns:
            Duration in seconds
        """
        try:
            if '-' not in time_str:
                logger.warning(f"Invalid time format: {time_str}")
                return 0.0
            
            start_time, end_time = time_str.split('-')
            
            # Parse start time
            start_parts = start_time.strip().split(':')
            if len(start_parts) != 2:
                logger.warning(f"Invalid start time format: {start_time}")
                return 0.0
            start_hour, start_min = map(int, start_parts)
            
            # Parse end time
            end_parts = end_time.strip().split(':')
            if len(end_parts) != 2:
                logger.warning(f"Invalid end time format: {end_time}")
                return 0.0
            end_hour, end_min = map(int, end_parts)
            
            # Validate time components
            if not (0 <= start_hour <= 23 and 0 <= start_min <= 59):
                logger.warning(f"Invalid start time values: {start_time}")
                return 0.0
            if not (0 <= end_hour <= 23 and 0 <= end_min <= 59):
                logger.warning(f"Invalid end time values: {end_time}")
                return 0.0
            
            # Calculate duration in seconds
            start_total_seconds = start_hour * 3600 + start_min * 60
            end_total_seconds = end_hour * 3600 + end_min * 60
            
            # Handle day rollover (end time is next day)
            if end_total_seconds < start_total_seconds:
                end_total_seconds += 24 * 3600
            
            duration_seconds = end_total_seconds - start_total_seconds
            return float(duration_seconds)
            
        except Exception as e:
            logger.warning(f"Error parsing time duration '{time_str}': {str(e)}")
            return 0.0
    
    def _calculate_event_rate(self, events: int, duration_seconds: float) -> float:
        """
        Calculate event rate based on events and duration.
        
        Formula: events / (duration_seconds * 8.02) * 100
        """
        try:
            if duration_seconds <= 0:
                return 0.0
            return events / (duration_seconds * 8.02) * 100
        except Exception as e:
            logger.warning(f"Error calculating event rate: {str(e)}")
            return 0.0
    
    def _calculate_avg_sensor_rec_uwb(self, raw_data_row: DeviceData) -> float:
        """Calculate average sensor recordings UWB"""
        sensor_values = [
            raw_data_row.EventsWithMeasFrom1Sensors,
            raw_data_row.EventsWithMeasFrom2Sensors,
            raw_data_row.EventsWithMeasFrom3Sensors,
            raw_data_row.EventsWithMeasFrom4Sensors,
            raw_data_row.EventsWithMeasFrom5Sensors,
            raw_data_row.EventsWithMeasFrom6Sensors,
            raw_data_row.EventsWithMeasFrom7Sensors,
            raw_data_row.EventsWithMeasFrom8Sensors
        ]
        
        sum_product = sum([sensor_values[i]*(i+1) for i in range(len(sensor_values))])
        total_sensors = sum(sensor_values)
        
        if total_sensors == 0:
            return 0.0
        
        return sum_product / total_sensors
    
    def _calculate_avg_aoa(self, raw_data_row: DeviceData) -> float:
        """Calculate average AOA (Angle of Arrival)"""
        angle_values = [
            raw_data_row.EventsWithAnglesFrom0Sensors,
            raw_data_row.EventsWithAnglesFrom1Sensors,
            raw_data_row.EventsWithAnglesFrom2Sensors,
            raw_data_row.EventsWithAnglesFrom3Sensors,
            raw_data_row.EventsWithAnglesFrom4Sensors,
            raw_data_row.EventsWithAnglesFrom5Sensors,
            raw_data_row.EventsWithAnglesFrom6Sensors,
            raw_data_row.EventsWithAnglesFrom7Sensors,
            raw_data_row.EventsWithAnglesFrom8Sensors
        ]
        
        sum_product = sum([angle_values[i]*i for i in range(len(angle_values))])
        total_angles = sum(angle_values[1:])  # Exclude 0 sensors
        
        if total_angles == 0:
            return 0.0
        
        return sum_product / total_angles
    
    def _calculate_avg_tdoa(self, raw_data_row: DeviceData) -> float:
        """Calculate average TDOA (Time Difference of Arrival)"""
        tdoa_values = [
            raw_data_row.EventsWithTdoasFrom1Sensors,
            raw_data_row.EventsWithTdoasFrom2Sensors,
            raw_data_row.EventsWithTdoasFrom3Sensors,
            raw_data_row.EventsWithTdoasFrom4Sensors,
            raw_data_row.EventsWithTdoasFrom5Sensors,
            raw_data_row.EventsWithTdoasFrom6Sensors,
            raw_data_row.EventsWithTdoasFrom7Sensors,
            raw_data_row.EventsWithTdoasFrom8Sensors
        ]
        
        sum_product = sum([tdoa_values[i]*(i+1) for i in range(len(tdoa_values))])
        total_tdoa = sum(tdoa_values[1:])  # Exclude 0 sensors
        
        if total_tdoa == 0:
            return 0.0
        
        return sum_product / total_tdoa
    
    def _calculate_outages(
        self, 
        raw_data_row: DeviceData, 
        duration_hours: float
    ) -> str:
        """
        Calculate outages status based on duration and thresholds.
        
        Returns "OK" or "NOK" based on conditional logic.
        """
        try:
            greater_than_5_secs = raw_data_row.NoSightingsForAtLeast5s
            greater_than_10_secs = raw_data_row.NoSightingsForAtLeast10s
            
            # Use fixed thresholds (frontend now handles dynamic thresholds for coloring)
            if duration_hours <= 2:
                threshold_5s = 1
                threshold_10s = 0
            elif duration_hours <= 4:
                threshold_5s = 2
                threshold_10s = 0
            elif duration_hours <= 8:
                threshold_5s = 4
                threshold_10s = 0
            else:  # <= 16
                threshold_5s = 12
                threshold_10s = 0
            
            # Return NOK if either threshold is exceeded
            if greater_than_5_secs > threshold_5s or greater_than_10_secs > threshold_10s:
                return "NOK"
            else:
                return "OK"
                
        except Exception as e:
            logger.warning(f"Error calculating outages: {str(e)}")
            return "NOK"  # Default to NOK on error for safety
    
    def _calculate_jumps_in_x(
        self, 
        raw_data_row: DeviceData, 
        duration_hours: float
    ) -> str:
        """
        Calculate jumps in X status based on duration and thresholds.
        
        Returns "OK" or "NOK" based on conditional logic.
        """
        try:
            jump_2m_x = raw_data_row.JumpsFurtherThan2mInX
            jump_3m_x = raw_data_row.JumpsFurtherThan3mInX
            jump_5m_x = raw_data_row.JumpsFurtherThan5mInX
            
            # Use fixed thresholds (frontend now handles dynamic thresholds for coloring)
            if duration_hours <= 2:
                thresh_2m = 4
                thresh_3m = 1
                thresh_5m = 0
            elif duration_hours <= 4:
                thresh_2m = 16
                thresh_3m = 4
                thresh_5m = 0
            elif duration_hours <= 8:
                thresh_2m = 32
                thresh_3m = 8
                thresh_5m = 0
            else:  # <= 16
                thresh_2m = 96
                thresh_3m = 24
                thresh_5m = 0
            
            # Return NOK if any threshold is exceeded
            if jump_2m_x > thresh_2m or jump_3m_x > thresh_3m or jump_5m_x > thresh_5m:
                return "NOK"
            else:
                return "OK"
                
        except Exception as e:
            logger.warning(f"Error calculating jumps in X: {str(e)}")
            return "NOK"  # Default to NOK on error for safety
    
    def _calculate_jumps_in_y(
        self, 
        raw_data_row: DeviceData, 
        duration_hours: float
    ) -> str:
        """
        Calculate jumps in Y status based on duration and thresholds.
        
        Returns "OK" or "NOK" based on conditional logic.
        """
        try:
            jump_2m_y = raw_data_row.JumpsFurtherThan2mInY
            jump_3m_y = raw_data_row.JumpsFurtherThan3mInY
            jump_5m_y = raw_data_row.JumpsFurtherThan5mInY
            
            # Use fixed thresholds (frontend now handles dynamic thresholds for coloring)
            if duration_hours <= 2:
                thresh_2m_y = 4
                thresh_3m_y = 1
                thresh_5m_y = 0
            elif duration_hours <= 4:
                thresh_2m_y = 16
                thresh_3m_y = 4
                thresh_5m_y = 0
            elif duration_hours <= 8:
                thresh_2m_y = 32
                thresh_3m_y = 8
                thresh_5m_y = 0
            else:  # <= 16
                thresh_2m_y = 96
                thresh_3m_y = 24
                thresh_5m_y = 0
            
            # Return NOK if any threshold is exceeded
            if jump_2m_y > thresh_2m_y or jump_3m_y > thresh_3m_y or jump_5m_y > thresh_5m_y:
                return "NOK"
            else:
                return "OK"
                
        except Exception as e:
            logger.warning(f"Error calculating jumps in Y: {str(e)}")
            return "NOK"  # Default to NOK on error for safety

def get_default_device_mappings() -> Dict[str, str]:
    """
    Get default device mappings.
    
    In a real implementation, this might load from a configuration file
    or database. For now, returns empty mapping (TagID = DeviceID).
    """
    return {}
