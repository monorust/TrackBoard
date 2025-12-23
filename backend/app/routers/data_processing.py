"""
Data processing endpoints for the Device Monitoring Dashboard API
"""
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import logging
import traceback
import gc
import os
import tempfile
from pathlib import Path

from ..models import DeviceData, ReportData
from ..services.csv_parser import DeviceCSVParser, CSVParseError
from ..services.report_calculator import ReportCalculator, ReportCalculationError
from ..utils.error_handling import (
    ErrorLogger, ErrorType, ErrorSeverity, 
    FileProcessingError, DataProcessingError, ResourceError,
    handle_file_processing_error, handle_data_processing_error, 
    handle_resource_error, handle_internal_error,
    monitor_resource_usage, cleanup_resources
)
from .files import uploaded_files, get_file_path

logger = logging.getLogger(__name__)
error_logger = ErrorLogger()

router = APIRouter(tags=["data-processing"])

# Initialize services
csv_parser = DeviceCSVParser()
report_calculator = ReportCalculator()


# Request models
class AnalyzeRequest(BaseModel):
    shift_duration: Optional[int] = 8


@router.post("/clear-session")
async def clear_session_data():
    """
    Clear session data including uploaded files and device mappings.
    """
    try:
        # Clear uploaded files
        from .files import uploaded_files
        uploaded_files.clear()
        
        # Clear device mappings
        from .device_mapping import device_mappings
        device_mappings.clear()
        
        # Perform cleanup
        cleanup_resources()
        
        return JSONResponse(status_code=200, content={
            "message": "Session data cleared successfully",
            "cleared_items": {
                "uploaded_files": True,
                "device_mappings": True,
                "resources_cleaned": True
            }
        })
        
    except Exception as e:
        logger.error(f"Error during session clear: {e}")
        return handle_internal_error(e, {"operation": "clear_session"})


@router.get("/processing-status")
async def get_processing_status():
    """
    Get the current session status.
    """
    try:
        # Monitor resource usage
        monitor_resource_usage()
        
        # Count files by status
        file_status_counts = {}
        file_details = []
        
        for file_id, file_record in uploaded_files.items():
            status = file_record.status
            file_status_counts[status] = file_status_counts.get(status, 0) + 1
            
            file_details.append({
                "id": file_id,
                "filename": file_record.filename,
                "size": file_record.size,
                "status": file_record.status,
                "uploaded_at": file_record.uploaded_at.isoformat() if file_record.uploaded_at else None
            })
        
        # Get device mappings count
        from .device_mapping import device_mappings
        
        status_info = {
            "uploaded_files_count": len(uploaded_files),
            "file_status_counts": file_status_counts,
            "file_details": file_details,
            "device_mappings_count": len(device_mappings),
            "ready_for_analysis": len(uploaded_files) > 0
        }
        
        return JSONResponse(status_code=200, content=status_info)
        
    except Exception as e:
        return handle_internal_error(e, {"operation": "get_processing_status"})


def clear_processed_data():
    """Clear session data (for application cleanup)"""
    try:
        # Clear device mappings
        from .device_mapping import device_mappings
        mappings_count = len(device_mappings)
        device_mappings.clear()
        
        # Perform garbage collection to free memory
        cleanup_resources()
        
        logger.info(f"Successfully cleared session data: {mappings_count} mappings")
        
    except Exception as e:
        logger.error(f"Error during data cleanup: {str(e)}")


@router.post("/cleanup")
async def manual_cleanup():
    """
    Manually trigger cleanup of session data and system resources.
    """
    try:
        # Perform cleanup
        clear_processed_data()
        
        # Monitor resource usage after cleanup
        monitor_resource_usage()
        
        return JSONResponse(status_code=200, content={
            "message": "Cleanup completed successfully",
            "cleanup_performed": True
        })
        
    except Exception as e:
        return handle_resource_error(e, {"operation": "manual_cleanup"})