"""
File management endpoints for the Device Monitoring Dashboard API
"""
import os
import uuid
import tempfile
from typing import List
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.responses import JSONResponse, StreamingResponse, FileResponse
from ..models import UploadedFile
from datetime import datetime
import aiofiles
import zipfile
import io
import json

router = APIRouter(tags=["files"])

# In-memory storage for uploaded files (session-based)
uploaded_files: dict[str, UploadedFile] = {}
file_storage_path = tempfile.mkdtemp()

# File validation constants
ALLOWED_EXTENSIONS = {".csv"}


def validate_csv_file(file: UploadFile) -> None:
    """Validate uploaded file is CSV format"""
    # Check file extension
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is required")
    
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400, 
            detail=f"Invalid file type. Only CSV files are allowed. Got: {file_ext}"
        )


@router.post("/upload", response_model=UploadedFile)
async def upload_file(
    file: UploadFile = File(...),
    shift_duration: str = "8hr"
):
    """
    Upload a CSV file for processing with shift duration parameter.
    
    Args:
        file: CSV file to upload (must have .ubievents format)
    """
    try:
        
        # Validate file
        validate_csv_file(file)
        
        # Read file content
        content = await file.read()
        actual_size = len(content)
        
        # Basic validation - just check it's not empty
        if len(content) == 0:
            raise HTTPException(status_code=400, detail="Empty file uploaded")
        
        # Generate unique ID for the file
        file_id = str(uuid.uuid4())
        
        # Save file to temporary storage
        file_path = os.path.join(file_storage_path, f"{file_id}_{file.filename}")
        async with aiofiles.open(file_path, 'wb') as f:
            await f.write(content)
        
        # Create file record with shift duration metadata
        uploaded_file = UploadedFile(
            id=file_id,
            filename=file.filename,
            size=actual_size,
            uploaded_at=datetime.now(),
            status="uploaded"
        )
        
        # Store shift duration with the file record
        uploaded_file.shift_duration = shift_duration
        
        # Store in memory
        uploaded_files[file_id] = uploaded_file
        
        return uploaded_file
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to upload file: {str(e)}")


@router.delete("/files")
async def delete_all_files():
    """Delete all uploaded files"""
    try:
        # Clean up file storage
        for file_id in uploaded_files.keys():
            file_record = uploaded_files[file_id]
            file_path = os.path.join(file_storage_path, f"{file_id}_{file_record.filename}")
            if os.path.exists(file_path):
                os.remove(file_path)
        
        # Clear in-memory storage
        uploaded_files.clear()
        
        return JSONResponse(
            status_code=200,
            content={
                "message": "All files deleted successfully",
                "cleared_items": {
                    "uploaded_files": True
                }
            }
        )
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete files: {str(e)}")


def get_file_path(file_id: str) -> str:
    """Get the physical file path for a given file ID"""
    if file_id not in uploaded_files:
        raise HTTPException(status_code=404, detail="File not found")
    
    file_record = uploaded_files[file_id]
    return os.path.join(file_storage_path, f"{file_id}_{file_record.filename}")


def cleanup_temp_files():
    """Clean up temporary files on application shutdown"""
    try:
        for file_id in list(uploaded_files.keys()):
            file_record = uploaded_files[file_id]
            file_path = os.path.join(file_storage_path, f"{file_id}_{file_record.filename}")
            if os.path.exists(file_path):
                os.remove(file_path)
        uploaded_files.clear()
        
        # Remove temp directory if empty
        if os.path.exists(file_storage_path) and not os.listdir(file_storage_path):
            os.rmdir(file_storage_path)
    except Exception:
        pass  # Ignore cleanup errors