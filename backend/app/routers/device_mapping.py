"""
Device mapping endpoints for the Device Monitoring Dashboard API
"""
import csv
import io
from typing import Dict
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel

router = APIRouter(prefix="/device-mapping", tags=["device-mapping"])

# In-memory storage for device mappings (Tag ID -> Device Name)
device_mappings: Dict[str, str] = {}

class MappingStats(BaseModel):
    totalMappings: int
    validMappings: int
    invalidMappings: int

class MappingUploadResponse(BaseModel):
    message: str
    stats: MappingStats

def parse_device_mapping_csv(content: str) -> Dict[str, str]:
    """
    Parse CSV content and extract Tag ID to Device Name mappings.
    
    Expected CSV format:
    - Comma or semicolon-separated values
    - Headers should include columns with "Name" and "Tag-ID" (case insensitive)
    - We need "Name" and "Tag-ID" columns
    
    Returns:
        Dict mapping Tag ID to Device Name
    """
    mappings = {}
    
    reader = csv.DictReader(io.StringIO(content), delimiter=';')
    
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
            
            # Remove any remaining quotes at the beginning
            while clean_field.startswith('"'):
                clean_field = clean_field[1:]
            while clean_field.endswith('"'):
                clean_field = clean_field[:-1]
                
            cleaned_fieldnames.append(clean_field)
    
    print(f"CSV columns found: {cleaned_fieldnames}")
    
    if 'Name' not in cleaned_fieldnames or 'Tag-ID' not in cleaned_fieldnames:
        raise ValueError(f"CSV must contain 'Name' and 'Tag-ID' columns.")
    
    for row_num, row in enumerate(reader, start=2):  # Start at 2 because of header
        try:
            # Clean up the row data (remove quotes and whitespace)
            cleaned_row = {}
            for key, value in row.items():
                if key:
                    # Clean key (remove BOM, quotes, whitespace)
                    clean_key = key
                    if clean_key.startswith('\ufeff'):
                        clean_key = clean_key[1:]
                    
                    clean_key = clean_key.strip().strip('"').strip()
                    
                    # Remove any remaining quotes
                    while clean_key.startswith('"'):
                        clean_key = clean_key[1:]
                    while clean_key.endswith('"'):
                        clean_key = clean_key[:-1]
                    
                    # Clean value
                    clean_value = value.strip('"').strip() if value else ""
                    cleaned_row[clean_key] = clean_value
            
            device_name = cleaned_row.get('Name', '').strip()
            tag_id = cleaned_row.get('Tag-ID', '').strip()
            
            # Skip rows with empty Tag-ID or Name
            if not tag_id or not device_name:
                continue
                
            # Only process rows with valid Tag-ID (not empty)
            if tag_id:
                mappings[tag_id] = device_name
                
        except Exception as e:
            # Log the error but continue processing other rows
            print(f"Error processing row {row_num}: {e}")
            continue
    
    return mappings

@router.post("/upload", response_model=MappingUploadResponse)
async def upload_device_mapping(file: UploadFile = File(...)):
    """
    Upload a CSV file containing device mappings (Tag ID -> Device Name).
    
    Expected CSV format:
    - Semicolon-separated values
    - Headers including "Name" and "Tag-ID"
    """
    try:
        # Validate file type
        if not file.filename or not file.filename.lower().endswith('.csv'):
            raise HTTPException(status_code=400, detail="File must be a CSV file")
        
        # Read file content
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="File is empty")
        
        # Decode content
        try:
            content_str = content.decode('utf-8')
        except UnicodeDecodeError:
            try:
                content_str = content.decode('latin-1')
            except UnicodeDecodeError:
                raise HTTPException(status_code=400, detail="Unable to decode file. Please ensure it's a valid CSV file.")
        
        # Parse the CSV and extract mappings
        try:
            new_mappings = parse_device_mapping_csv(content_str)
            print(f"Parsed {len(new_mappings)} device mappings")
            print(f"Sample mappings: {dict(list(new_mappings.items())[:3])}")
        except ValueError as e:
            print(f"CSV parsing error: {str(e)}")
            raise HTTPException(status_code=400, detail=str(e))
        
        # Count statistics
        total_lines = len(content_str.splitlines()) - 1  # Subtract header
        valid_mappings = len(new_mappings)
        invalid_mappings = max(0, total_lines - valid_mappings)
        
        # Update global mappings
        global device_mappings
        device_mappings.clear()
        device_mappings.update(new_mappings)
        
        stats = MappingStats(
            totalMappings=total_lines,
            validMappings=valid_mappings,
            invalidMappings=invalid_mappings
        )
        
        return MappingUploadResponse(
            message=f"Device mapping uploaded successfully. {valid_mappings} mappings processed.",
            stats=stats
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process mapping file.")

@router.get("/mappings")
async def get_device_mappings():
    """Get current device mappings"""
    return {
        "mappings": device_mappings,
        "count": len(device_mappings)
    }

@router.delete("/clear")
async def clear_device_mappings():
    """Clear all device mappings"""
    global device_mappings
    cleared_count = len(device_mappings)
    device_mappings.clear()
    
    return JSONResponse(
        status_code=200,
        content={
            "message": f"Device mappings cleared successfully. {cleared_count} mappings removed.",
            "cleared_count": cleared_count
        }
    )

def get_device_name(tag_id: str) -> str:
    """
    Get device name for a given tag ID.
    Returns the mapped device name if available, otherwise returns the original tag ID.
    """
    return device_mappings.get(tag_id, tag_id)

