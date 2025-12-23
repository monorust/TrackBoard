"""
FastAPI main application entry point with enhanced error handling
"""
import logging
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from .routers import files, data_processing, device_mapping, database
from .utils.error_handling import (
    ErrorLogger, ErrorType, ErrorSeverity,
    handle_validation_error, handle_internal_error,
    cleanup_resources
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

logger = logging.getLogger(__name__)
error_logger = ErrorLogger()

app = FastAPI(
    title="Device Monitoring Dashboard API",
    description="Backend API for processing device monitoring CSV files with enhanced error handling",
    version="1.0.0"
)

# Configure CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://localhost:80"],  # Nginx proxy
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Global exception handlers
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Handle request validation errors"""
    error_detail = error_logger.log_error(
        error=exc,
        error_type=ErrorType.VALIDATION,
        severity=ErrorSeverity.LOW,
        context={
            "url": str(request.url),
            "method": request.method,
            "validation_errors": exc.errors()
        },
        user_message="Invalid request data provided.",
        suggestions=[
            "Check that all required fields are provided",
            "Verify data types match the expected format"
        ],
        retryable=True
    )
    
    return JSONResponse(
        status_code=422,
        content={
            "error": True,
            "error_id": error_detail.error_id,
            "error_type": "validation",
            "message": "Invalid request data",
            "details": exc.errors(),
            "suggestions": error_detail.suggestions
        }
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Handle HTTP exceptions"""
    error_detail = error_logger.log_error(
        error=exc,
        error_type=ErrorType.NOT_FOUND if exc.status_code == 404 else ErrorType.INTERNAL,
        severity=ErrorSeverity.LOW if exc.status_code < 500 else ErrorSeverity.HIGH,
        context={
            "url": str(request.url),
            "method": request.method,
            "status_code": exc.status_code
        },
        user_message=exc.detail if exc.detail else "An error occurred",
        retryable=exc.status_code >= 500
    )
    
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": True,
            "error_id": error_detail.error_id,
            "error_type": error_detail.error_type,
            "message": exc.detail,
            "retryable": error_detail.retryable
        }
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Handle all other exceptions"""
    error_detail = error_logger.log_error(
        error=exc,
        error_type=ErrorType.INTERNAL,
        severity=ErrorSeverity.CRITICAL,
        context={
            "url": str(request.url),
            "method": request.method,
            "exception_type": type(exc).__name__
        },
        user_message="An unexpected error occurred. Please try again later.",
        suggestions=[
            "Try refreshing the page",
            "Contact support if the issue persists"
        ],
        retryable=True
    )
    
    return JSONResponse(
        status_code=500,
        content={
            "error": True,
            "error_id": error_detail.error_id,
            "error_type": "internal",
            "message": "An unexpected error occurred",
            "retryable": True,
            "suggestions": error_detail.suggestions
        }
    )


# Include routers
app.include_router(files.router)
app.include_router(data_processing.router)
app.include_router(device_mapping.router)
app.include_router(database.router)


@app.get("/")
async def root():
    return {"message": "Device Monitoring Dashboard API"}


@app.on_event("startup")
async def startup_event():
    """Initialize application on startup"""
    logger.info("Device Monitoring Dashboard API starting up")


@app.on_event("shutdown")
async def shutdown_event():
    """Clean up resources on application shutdown"""
    logger.info("Device Monitoring Dashboard API shutting down")
    
    try:
        # Clean up temporary files
        files.cleanup_temp_files()
        logger.info("Cleaned up temporary files")
        
        # Clear session data
        data_processing.clear_processed_data()
        logger.info("Cleared session data")
        
        # Perform final resource cleanup
        cleanup_resources()
        logger.info("Performed final resource cleanup")
        
    except Exception as e:
        logger.error(f"Error during shutdown cleanup: {str(e)}")


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    try:
        return {
            "status": "healthy",
            "service": "Device Monitoring Dashboard API",
            "version": "1.0.0"
        }
        
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "error": "Health check failed"
            }
        )