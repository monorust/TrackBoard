"""
Database management API endpoints
"""
from typing import List, Dict, Any
from fastapi import APIRouter, HTTPException, status, UploadFile, File
from pydantic import BaseModel
import logging

from ..database_manager import db_manager
from ..models import DeviceMapping

logger = logging.getLogger(__name__)


router = APIRouter(prefix="/database", tags=["database"])


class CreateDatabaseRequest(BaseModel):
    name: str
    shift_duration: float


class DatabaseResponse(BaseModel):
    name: str
    created_at: str
    shift_duration: float
    last_updated: str
    days_processed: int


@router.post("/create", response_model=DatabaseResponse)
async def create_database(request: CreateDatabaseRequest):
    """Create a new database"""
    try:
        print(f"Creating database: {request.name} with shift duration: {request.shift_duration}")
        metadata = db_manager.create_database(request.name, request.shift_duration)
        print(f"Database created successfully: {metadata}")
        return DatabaseResponse(**metadata)
    except ValueError as e:
        print(f"Database creation validation error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        print(f"Database creation error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create database: {str(e)}"
        )


@router.get("/list", response_model=List[DatabaseResponse])
async def list_databases():
    """List all available databases"""
    try:
        databases = db_manager.list_databases()
        return [DatabaseResponse(**db) for db in databases]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to list databases: {str(e)}"
        )


@router.get("/load/{db_name}", response_model=DatabaseResponse)
async def load_database(db_name: str):
    """Load a specific database"""
    try:
        metadata = db_manager.load_database(db_name)
        return DatabaseResponse(**metadata)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load database: {str(e)}"
        )


@router.delete("/delete/{db_name}")
async def delete_database(db_name: str):
    """Delete a database"""
    try:
        success = db_manager.delete_database(db_name)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Database '{db_name}' not found"
            )
        return {"message": f"Database '{db_name}' deleted successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete database: {str(e)}"
        )


@router.get("/{db_name}/raw-data")
async def get_raw_data(db_name: str):
    """Get raw data from a database"""
    try:
        data = db_manager.get_raw_data(db_name)
        return {"data": data}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get raw data: {str(e)}"
        )


@router.get("/{db_name}/report-data")
async def get_report_data(db_name: str):
    """Get report data from a database"""
    try:
        data = db_manager.get_report_data(db_name)
        return {"data": data}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get report data: {str(e)}"
        )


class UpdateReportDataRequest(BaseModel):
    report_data: List[Dict[str, Any]]


@router.put("/{db_name}/report-data")
async def update_report_data(db_name: str, request: UpdateReportDataRequest):
    """Update report data in a database (including comments)"""
    try:
        db_manager.update_report_data(db_name, request.report_data)
        return {"message": "Report data updated successfully"}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update report data: {str(e)}"
        )


@router.get("/{db_name}/mappings", response_model=List[DeviceMapping])
async def get_mappings(db_name: str):
    """Get device mappings from a database"""
    try:
        mappings = db_manager.get_mappings(db_name)
        return mappings
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get mappings: {str(e)}"
        )


@router.get("/{db_name}/current-mapping-file")
async def get_current_mapping_file(db_name: str):
    """Get the filename of the current mapping file"""
    try:
        filename = db_manager.get_current_mapping_filename(db_name)
        return {"current_mapping_file": filename}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get current mapping file: {str(e)}"
        )


@router.get("/{db_name}/parameters")
async def get_parameters(db_name: str):
    """Get parameters from a database"""
    try:
        parameters = db_manager.get_parameters(db_name)
        return {"parameters": parameters}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get parameters: {str(e)}"
        )


@router.put("/{db_name}/parameters")
async def update_parameters(db_name: str, parameters: Dict[str, float]):
    """Update parameters for a database"""
    try:
        db_manager.update_parameters(db_name, parameters)
        return {"message": "Parameters updated successfully"}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update parameters: {str(e)}"
        )


@router.delete("/{db_name}/delete-mapping")
async def delete_database_mapping(db_name: str):
    """Delete the current mapping file from a specific database"""
    try:
        success = db_manager.delete_current_mapping(db_name)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No mapping file found in database '{db_name}'"
            )
        return {"message": f"Mapping file deleted successfully from database '{db_name}'"}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete mapping file: {str(e)}"
        )


@router.post("/{db_name}/upload-mapping")
async def upload_database_mapping(db_name: str, file: UploadFile = File(...)):
    """Upload a mapping file for a specific database"""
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
        
        # Process the mapping file for this database
        result = db_manager.process_mapping_upload(db_name, content_str, file.filename)
        
        return {
            "message": f"Mapping file uploaded successfully for database '{db_name}'",
            "original_filename": file.filename,
            "stats": result
        }
        
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload mapping file: {str(e)}"
        )


@router.post("/{db_name}/analyze")
async def analyze_database_files(db_name: str, request: Dict[str, Any]):
    """
    Analyze uploaded files and append results to the specified database.
    
    This endpoint:
    1. Uses the database's shift duration and device mappings
    2. Processes all currently uploaded files
    3. Appends raw and report data to the database
    4. Returns analysis results
    """
    try:
        # Validate database exists
        try:
            db_metadata = db_manager.load_database(db_name)
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(e)
            )
        
        # Import required modules
        from ..routers.files import uploaded_files, get_file_path
        from ..services.csv_parser import DeviceCSVParser, CSVParseError
        from ..services.report_calculator import ReportCalculator
        import os
        
        # Check if files are uploaded
        if not uploaded_files:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No files uploaded for analysis"
            )
        
        # Initialize services
        csv_parser = DeviceCSVParser()
        report_calculator = ReportCalculator()
        
        # Get database shift duration
        shift_duration_hours = str(db_metadata["shift_duration"])
        
        # Process each uploaded file
        all_raw_data = []
        processing_errors = []
        files_processed = 0
        files_with_errors = 0
        duplicate_files = []
        
        for file_id, file_record in uploaded_files.items():
            try:
                # Update file status to processing
                file_record.status = "processing"
                
                # Get file path and validate file exists
                file_path = get_file_path(file_id)
                if not os.path.exists(file_path):
                    raise ValueError(f"File not found: {file_record.filename}")
                
                # Parse CSV with database shift duration
                try:
                    raw_data = csv_parser.parse_csv_file(file_path, shift_duration_hours)
                    
                    if not raw_data:
                        raise ValueError(f"No valid data found in file: {file_record.filename}")
                    
                    all_raw_data.extend(raw_data)
                    files_processed += 1
                    
                    # Update file status to processed
                    file_record.status = "processed"
                    
                except CSVParseError as e:
                    raise ValueError(f"CSV parsing failed: {str(e)}")
                
            except Exception as e:
                file_record.status = "error"
                files_with_errors += 1
                error_msg = f"Error processing {file_record.filename}: {str(e)}"
                processing_errors.append(error_msg)
                continue
        
        # If no files were successfully processed, return the analysis results without failing
        if not all_raw_data:
            # Prepare response for case where no new data was processed
            response_data = {
                "message": f"Analysis completed for database '{db_name}'. No new data was processed.",
                "files_processed": files_processed,
                "files_with_errors": files_with_errors,
                "raw_data_records": 0,
                "report_data_records": 0,
                "processing_errors": processing_errors if processing_errors else None,
                "duplicate_files": duplicate_files if duplicate_files else None,
                "database_updated": False
            }
            return response_data
        
        # Get device mappings from database for report calculation
        device_mappings = db_manager.get_mappings(db_name)
        
        # Convert mappings to the format expected by report calculator
        mappings_dict = {mapping.tag_id: mapping.device_id for mapping in device_mappings}
        
        # Process each file individually to track file indexes
        for file_id, file_record in uploaded_files.items():
            if file_record.status == "processed":
                # Get file-specific raw data
                file_path = get_file_path(file_id)
                file_raw_data = []
                
                # Re-parse this specific file to get its data
                try:
                    file_raw_data = csv_parser.parse_csv_file(file_path, shift_duration_hours)
                except:
                    continue  # Skip files that failed parsing
                
                if file_raw_data:
                    # Check for potential duplicates before processing
                    potential_duplicates = db_manager.find_potential_duplicate_files(
                        db_name, 
                        file_record.filename, 
                        file_record.size, 
                        len(file_raw_data)
                    )
                    
                    # Atomically check and add file to database history
                    file_index, was_added = db_manager.add_processed_file_if_not_exists(
                        db_name, 
                        file_record.filename, 
                        file_record.size, 
                        len(file_raw_data)
                    )
                    
                    if was_added:
                        # File was newly added, append its data
                        logger.info(f"Processing new file '{file_record.filename}' with index {file_index}")
                        db_manager.append_raw_data(db_name, file_raw_data, file_index)
                        
                        # Generate and append report data with file index
                        file_report_data = report_calculator.calculate_report_data(
                            raw_data=file_raw_data,
                            device_mappings=mappings_dict,
                            report_parameters={}
                        )
                        db_manager.append_report_data(db_name, file_report_data, file_index)
                        
                        # Warn about potential duplicates if any were found
                        if potential_duplicates:
                            high_confidence_dupes = [d for d in potential_duplicates if d["confidence"] == "high"]
                            medium_confidence_dupes = [d for d in potential_duplicates if d["confidence"] == "medium"]
                            
                            if medium_confidence_dupes:
                                warning_msg = f"Warning: File '{file_record.filename}' has similar characteristics to previously processed files: "
                                similar_files = [d["file_record"]["filename"] for d in medium_confidence_dupes]
                                warning_msg += ", ".join(similar_files)
                                processing_errors.append(warning_msg)
                    else:
                        # File was already processed, mark as duplicate
                        logger.warning(f"Duplicate file detected: '{file_record.filename}' (file_index: {file_index})")
                        file_record.status = "duplicate"
                        duplicate_files.append(file_record.filename)
                        files_with_errors += 1
                        files_processed -= 1  # Adjust count since this wasn't actually processed
                        processing_errors.append(f"File '{file_record.filename}' has already been processed in this database.")
        
        # Report data is generated per file above
        
        # Collect file statuses for frontend
        file_statuses = {}
        for file_id, file_record in uploaded_files.items():
            file_statuses[file_record.filename] = file_record.status
        
        # Prepare response
        response_data = {
            "message": f"Files analyzed and data appended to database '{db_name}' successfully",
            "files_processed": files_processed,
            "files_with_errors": files_with_errors,
            "raw_data_records": len(all_raw_data),
            "report_data_records": len(all_raw_data),  # Approximate since report data is generated per file
            "processing_errors": processing_errors if processing_errors else None,
            "duplicate_files": duplicate_files if duplicate_files else None,
            "file_statuses": file_statuses,
            "database_updated": True
        }
        
        return response_data
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to analyze files for database: {str(e)}"
        )


@router.get("/{db_name}/processed-files")
async def get_processed_files(db_name: str):
    """Get the list of processed files for a database"""
    try:
        files = db_manager.get_processed_files(db_name)
        return {"processed_files": files}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get processed files: {str(e)}"
        )


@router.delete("/{db_name}/processed-files/{file_index}")
async def delete_processed_file(db_name: str, file_index: int):
    """Delete a processed file and all its associated data"""
    try:
        result = db_manager.delete_processed_file(db_name, file_index)
        return {
            "message": f"File '{result['deleted_file']['filename']}' deleted successfully",
            "deleted_file": result["deleted_file"],
            "raw_records_deleted": result["raw_records_deleted"],
            "report_records_deleted": result["report_records_deleted"]
        }
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete processed file: {str(e)}"
        )


@router.get("/{db_name}/check-file/{filename}")
async def check_file_exists(db_name: str, filename: str):
    """Check if a filename already exists in the database"""
    try:
        exists = db_manager.is_filename_already_processed(db_name, filename)
        return {"exists": exists}
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to check file existence: {str(e)}"
        )