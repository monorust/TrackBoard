"""
Enhanced error handling utilities for the Device Monitoring Dashboard backend
"""
import logging
import traceback
import sys
from typing import Dict, Any, Optional, List
from datetime import datetime
from enum import Enum
from pydantic import BaseModel
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
import uuid

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler('app.log', mode='a')
    ]
)

logger = logging.getLogger(__name__)


class ErrorType(str, Enum):
    """Error type enumeration"""
    VALIDATION = "validation"
    FILE_PROCESSING = "file_processing"
    DATA_PROCESSING = "data_processing"
    NETWORK = "network"
    RESOURCE = "resource"
    AUTHENTICATION = "authentication"
    AUTHORIZATION = "authorization"
    NOT_FOUND = "not_found"
    CONFLICT = "conflict"
    INTERNAL = "internal"


class ErrorSeverity(str, Enum):
    """Error severity levels"""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ErrorDetail(BaseModel):
    """Structured error detail model"""
    error_id: str
    error_type: ErrorType
    severity: ErrorSeverity
    message: str
    details: Optional[str] = None
    context: Optional[Dict[str, Any]] = None
    timestamp: datetime
    traceback: Optional[str] = None
    user_message: Optional[str] = None
    suggestions: Optional[List[str]] = None
    retryable: bool = False


class ErrorLogger:
    """Enhanced error logging with structured data"""
    
    def __init__(self):
        self.logger = logging.getLogger(self.__class__.__name__)
    
    def log_error(
        self,
        error: Exception,
        error_type: ErrorType = ErrorType.INTERNAL,
        severity: ErrorSeverity = ErrorSeverity.MEDIUM,
        context: Optional[Dict[str, Any]] = None,
        user_message: Optional[str] = None,
        suggestions: Optional[List[str]] = None,
        retryable: bool = False
    ) -> ErrorDetail:
        """
        Log an error with structured information
        
        Args:
            error: The exception that occurred
            error_type: Type of error
            severity: Severity level
            context: Additional context information
            user_message: User-friendly error message
            suggestions: List of suggested actions
            retryable: Whether the operation can be retried
            
        Returns:
            ErrorDetail object with structured error information
        """
        error_id = str(uuid.uuid4())
        
        error_detail = ErrorDetail(
            error_id=error_id,
            error_type=error_type,
            severity=severity,
            message=str(error),
            details=getattr(error, 'details', None),
            context=context or {},
            timestamp=datetime.now(),
            traceback=traceback.format_exc() if severity in [ErrorSeverity.HIGH, ErrorSeverity.CRITICAL] else None,
            user_message=user_message,
            suggestions=suggestions,
            retryable=retryable
        )
        
        # Log based on severity
        log_message = f"[{error_id}] {error_type.value}: {str(error)}"
        if context:
            log_message += f" | Context: {context}"
        
        if severity == ErrorSeverity.CRITICAL:
            self.logger.critical(log_message, exc_info=True)
        elif severity == ErrorSeverity.HIGH:
            self.logger.error(log_message, exc_info=True)
        elif severity == ErrorSeverity.MEDIUM:
            self.logger.warning(log_message)
        else:
            self.logger.info(log_message)
        
        return error_detail


# Global error logger instance
error_logger = ErrorLogger()


class ValidationError(Exception):
    """Custom validation error"""
    def __init__(self, message: str, field: Optional[str] = None, value: Any = None):
        self.message = message
        self.field = field
        self.value = value
        super().__init__(message)


class FileProcessingError(Exception):
    """Custom file processing error"""
    def __init__(self, message: str, filename: Optional[str] = None, line_number: Optional[int] = None):
        self.message = message
        self.filename = filename
        self.line_number = line_number
        super().__init__(message)


class DataProcessingError(Exception):
    """Custom data processing error"""
    def __init__(self, message: str, record_id: Optional[str] = None, operation: Optional[str] = None):
        self.message = message
        self.record_id = record_id
        self.operation = operation
        super().__init__(message)


class ResourceError(Exception):
    """Custom resource error (memory, disk, etc.)"""
    def __init__(self, message: str, resource_type: Optional[str] = None, current_usage: Optional[str] = None):
        self.message = message
        self.resource_type = resource_type
        self.current_usage = current_usage
        super().__init__(message)


def create_error_response(
    error_detail: ErrorDetail,
    status_code: int = 500
) -> JSONResponse:
    """
    Create a standardized error response
    
    Args:
        error_detail: Structured error information
        status_code: HTTP status code
        
    Returns:
        JSONResponse with error information
    """
    response_data = {
        "error": True,
        "error_id": error_detail.error_id,
        "error_type": error_detail.error_type,
        "message": error_detail.user_message or error_detail.message,
        "timestamp": error_detail.timestamp.isoformat(),
        "retryable": error_detail.retryable
    }
    
    # Add suggestions if available
    if error_detail.suggestions:
        response_data["suggestions"] = error_detail.suggestions
    
    # Add details for development environment
    if logger.level <= logging.DEBUG:
        response_data["details"] = error_detail.details
        response_data["context"] = error_detail.context
        if error_detail.traceback:
            response_data["traceback"] = error_detail.traceback
    
    return JSONResponse(
        status_code=status_code,
        content=response_data
    )


def handle_validation_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle validation errors"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.VALIDATION,
        severity=ErrorSeverity.LOW,
        context=context,
        user_message="Invalid input data. Please check your request and try again.",
        suggestions=[
            "Verify that all required fields are provided",
            "Check that data types match the expected format",
            "Ensure file formats are supported (CSV only)"
        ],
        retryable=True
    )
    return create_error_response(error_detail, 400)


def handle_file_processing_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle file processing errors"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.FILE_PROCESSING,
        severity=ErrorSeverity.MEDIUM,
        context=context,
        user_message="Error processing uploaded file. Please check the file format and try again.",
        suggestions=[
            "Ensure the file is a valid CSV format",
            "Check that the file is not corrupted",
            "Verify the file is not corrupted",
            "Make sure the CSV contains the expected columns"
        ],
        retryable=True
    )
    return create_error_response(error_detail, 422)


def handle_data_processing_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle data processing errors"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.DATA_PROCESSING,
        severity=ErrorSeverity.MEDIUM,
        context=context,
        user_message="Error processing data. Some records may have been skipped.",
        suggestions=[
            "Check if the data format matches expected structure",
            "Verify that numeric values are valid",
            "Try processing smaller batches of data",
            "Contact support if the issue persists"
        ],
        retryable=True
    )
    return create_error_response(error_detail, 422)


def handle_resource_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle resource errors (memory, disk space, etc.)"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.RESOURCE,
        severity=ErrorSeverity.HIGH,
        context=context,
        user_message="Server resources are temporarily unavailable. Please try again later.",
        suggestions=[
            "Try uploading smaller files",
            "Wait a few minutes before retrying",
            "Contact support if the issue persists"
        ],
        retryable=True
    )
    return create_error_response(error_detail, 503)


def handle_not_found_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle not found errors"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.NOT_FOUND,
        severity=ErrorSeverity.LOW,
        context=context,
        user_message="The requested resource was not found.",
        suggestions=[
            "Check that the resource ID is correct",
            "Verify that the resource hasn't been deleted",
            "Try refreshing the page"
        ],
        retryable=False
    )
    return create_error_response(error_detail, 404)


def handle_internal_error(error: Exception, context: Optional[Dict[str, Any]] = None) -> JSONResponse:
    """Handle internal server errors"""
    error_detail = error_logger.log_error(
        error=error,
        error_type=ErrorType.INTERNAL,
        severity=ErrorSeverity.CRITICAL,
        context=context,
        user_message="An unexpected error occurred. Please try again later.",
        suggestions=[
            "Try refreshing the page",
            "Wait a few minutes before retrying",
            "Contact support if the issue persists"
        ],
        retryable=True
    )
    return create_error_response(error_detail, 500)





def monitor_resource_usage():
    """Monitor system resource usage and log warnings"""
    try:
        import psutil
        
        # Check memory usage
        memory = psutil.virtual_memory()
        if memory.percent > 85:
            logger.warning(f"High memory usage: {memory.percent}%")
        
        # Check disk usage
        disk = psutil.disk_usage('/')
        if disk.percent > 90:
            logger.warning(f"High disk usage: {disk.percent}%")
            
    except ImportError:
        # psutil not available, skip monitoring
        pass
    except Exception as e:
        logger.warning(f"Error monitoring resource usage: {str(e)}")


def cleanup_resources():
    """Clean up system resources"""
    try:
        import gc
        gc.collect()
        logger.info("Performed garbage collection")
    except Exception as e:
        logger.warning(f"Error during resource cleanup: {str(e)}")


