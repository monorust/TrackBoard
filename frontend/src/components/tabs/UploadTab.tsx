import React, { useCallback, useState } from "react";
import {
  Box,
  Typography,
  Paper,
  Button,
  List,
  ListItem,
  ListItemText,
  Chip,
  Divider,
  CircularProgress,
} from "@mui/material";
import {
  CloudUpload as CloudUploadIcon,
  Delete as DeleteIcon,
  InsertDriveFile as FileIcon,
} from "@mui/icons-material";
import toast from 'react-hot-toast';
import { useAppContext } from "../../context/AppContext";
import { UploadedFile } from "../../types";
import {
  uploadFile,
  AnalyzeResponse,
  getDatabaseProcessedFiles,
  deleteDatabaseProcessedFile,
  checkFileExistsInDatabase,
} from "../../services/api";
import {
  validateFiles,
  formatFileSize,
} from "../../utils/errorHandling";

const UploadTab: React.FC = () => {
  const { state, actions } = useAppContext();
  const [dragActive, setDragActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);

  const [processedFiles, setProcessedFiles] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Handle file processing with enhanced validation
  const processFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      const { validFiles: validFileObjects, errors } = validateFiles(fileArray);

      // Show validation errors as toast
      if (errors.length > 0) {
        errors.forEach((errorMessage) => {
          toast.error(errorMessage);
        });
      }

      if (validFileObjects.length === 0) {
        return;
      }

      // Show loading state while checking for duplicates
      setIsCheckingDuplicates(true);

      try {
        // Check for duplicate files in current session and database before uploading
        const filesToUpload = [];
        
        for (const file of validFileObjects) {
          // Check session duplicates
          const isDuplicateInSession = state.uploadedFiles.some(
            (uploadedFile) => uploadedFile.filename === file.name
          );

          if (isDuplicateInSession) {
            toast.error(`File already uploaded`);
            continue;
          }

          // Check database duplicates
          if (state.currentDatabase) {
            try {
              const isDuplicateInDatabase = await checkFileExistsInDatabase(
                state.currentDatabase.name, 
                file.name
              );

              if (isDuplicateInDatabase) {
                toast.error(`File already exists in database"`);
                continue;
              }
            } catch (error) {
              // If we can't check the database, allow the upload and let the backend handle it
              console.warn(`Failed to check database for file ${file.name}:`, error);
            }
          }

          filesToUpload.push(file);
        }

        // Upload valid files to backend
        if (filesToUpload.length > 0) {
          const uploadPromises = filesToUpload.map(async (file) => {
            try {
              // Upload file to backend with database shift duration
              const uploadResponse = await uploadFile(file, state.currentDatabase?.shift_duration || 8);

              // Create UploadedFile object with backend response data
              const uploadedFile: UploadedFile = {
                id: uploadResponse.id,
                filename: uploadResponse.filename,
                size: uploadResponse.size,
                uploadedAt: new Date(uploadResponse.uploaded_at),
                status: "uploaded",
              };

              return uploadedFile;
            } catch (error) {
              toast.error(`Failed to upload ${file.name}`);
              return null;
            }
          });

          // Wait for all uploads to complete
          const uploadResults = await Promise.all(uploadPromises);
          const successfulUploads = uploadResults.filter(
            (result) => result !== null
          ) as UploadedFile[];

          if (successfulUploads.length > 0) {
            actions.addFiles(successfulUploads);
            toast.success(`${successfulUploads.length} files uploaded`);
          }
        }
      } finally {
        setIsCheckingDuplicates(false);
      }
    },
    [actions, state.currentDatabase, state.uploadedFiles]
  );

  // Handle drag events
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDragIn = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setDragActive(true);
    }
  }, []);

  const handleDragOut = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);

      if (isCheckingDuplicates) {
        return;
      }

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        await processFiles(e.dataTransfer.files);
      }
    },
    [processFiles, isCheckingDuplicates]
  );

  // Handle file input change
  const handleFileInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      if (isCheckingDuplicates) {
        return;
      }

      if (e.target.files && e.target.files.length > 0) {
        await processFiles(e.target.files);
        // Reset input value to allow selecting the same file again
        e.target.value = "";
      }
    },
    [processFiles, isCheckingDuplicates]
  );

  // Handle delete individual uploaded file
  const handleDeleteUploadedFile = useCallback(async (fileId: string) => {
    try {
      // Remove file from frontend state
      actions.removeFile(fileId);

      toast.success('Selected file removed');
    } catch (error) {
      toast.error("Failed to delete file");
    }
  }, [actions]);

  // Handle analyze files with database integration
  const handleAnalyzeFiles = useCallback(async () => {
    if (!state.currentDatabase) {
      toast.error("No database selected");
      return;
    }

    if (state.uploadedFiles.length === 0) {
      toast.error("No files uploaded");
      return;
    }

    // Prevent double-clicks
    if (isAnalyzing || state.isProcessing) {
      return;
    }

    try {
      setIsAnalyzing(true);
      actions.setProcessing(true);

      // Update file statuses to processing
      state.uploadedFiles.forEach((file) => {
        actions.updateFileStatus(file.id, "processing");
      });

      // Use database-integrated analysis endpoint
      const { analyzeDatabaseFiles } = await import("../../services/api");
      const response: AnalyzeResponse = await analyzeDatabaseFiles(state.currentDatabase!.name, state.currentDatabase!.shift_duration);

      // Update file statuses based on backend processing results
      state.uploadedFiles.forEach((file) => {
        const backendStatus = response.file_statuses?.[file.filename] || "error";
        actions.updateFileStatus(file.id, backendStatus as "uploaded" | "processing" | "processed" | "error");
      });

      // Fetch updated database data after successful analysis
      try {
        if (!state.currentDatabase) {
          throw new Error("Database was deselected during processing");
        }

        const { getDatabaseRawData, getDatabaseReportData } = await import("../../services/api");
        const [rawDataResponse, reportDataResponse] = await Promise.all([
          getDatabaseRawData(state.currentDatabase!.name),
          getDatabaseReportData(state.currentDatabase!.name),
        ]);

        // Update the state with the new data from database
        actions.setRawData(rawDataResponse || []);
        actions.setReportData(reportDataResponse || []);

        // Load device mappings from the current database
        try {
          const { getDatabaseMappings } = await import("../../services/api");
          const mappingsResponse = await getDatabaseMappings(state.currentDatabase.name);
          if (mappingsResponse.length > 0) {
            // Convert to the expected format
            const mappingDict = mappingsResponse.reduce((acc: any, mapping: any) => {
              acc[mapping.tag_id] = mapping.device_id;
              return acc;
            }, {});
            actions.setDeviceMapping(mappingDict);
          }
        } catch (mappingError) {
          // Silently handle mapping load error - not critical for analysis success
        }

        // Reload processed files history
        await loadProcessedFilesHistory();
      } catch (dataError) {
        // Log data fetch error but don't fail the entire operation
        toast.error("Failed to fetch updated data");
      }

      // Show success toast with appropriate message
      if (response.files_processed > 0) {
        toast.success(`${response.files_processed} files analyzed`);
      } else {
        toast.error("Analysis failed");
      }
    } catch (error) {
      toast.error("Analysis failed");

      // Reset file statuses on error
      state.uploadedFiles.forEach((file) => {
        if (file.status === "processing") {
          actions.updateFileStatus(file.id, "uploaded");
        }
      });
    } finally {
      actions.setProcessing(false);
      setIsAnalyzing(false);
    }
  }, [state.uploadedFiles, actions, state.currentDatabase]);

  // Load processed files history when database changes
  React.useEffect(() => {
    if (state.currentDatabase) {
      loadProcessedFilesHistory();
    } else {
      setProcessedFiles([]);
    }
  }, [state.currentDatabase]);

  const loadProcessedFilesHistory = async () => {
    if (!state.currentDatabase) return;

    setLoadingHistory(true);
    try {
      const files = await getDatabaseProcessedFiles(state.currentDatabase.name);
      setProcessedFiles(files);
    } catch (error) {
      setProcessedFiles([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDeleteProcessedFile = async (fileIndex: number, filename: string) => {
    if (!state.currentDatabase) return;

    if (!window.confirm(`Are you sure you want to delete "${filename}" and all its associated data? This action cannot be undone.`)) {
      return;
    }

    try {
      await deleteDatabaseProcessedFile(state.currentDatabase.name, fileIndex);

      // Reload processed files history
      await loadProcessedFilesHistory();

      // Reload data in other tabs
      const { getDatabaseRawData, getDatabaseReportData } = await import("../../services/api");
      const [rawData, reportData] = await Promise.all([
        getDatabaseRawData(state.currentDatabase.name),
        getDatabaseReportData(state.currentDatabase.name),
      ]);

      actions.setRawData(rawData);
      actions.setReportData(reportData);

      // Show success toast
      toast.success(`File deleted`);
    } catch (error) {
      toast.error(`Failed to delete file`);
    }
  };

  const canAnalyze = state.uploadedFiles.length > 0 && !state.isProcessing && !isAnalyzing;

  // Check if database is selected
  if (!state.currentDatabase) {
    return (
      <Box sx={{ p: 3 }}>
        <Paper elevation={2} sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            No Database Selected
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Please select a database from the Home tab before uploading files.
          </Typography>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Current Database Info */}
      <Paper elevation={1} sx={{ p: 2, mb: 3, backgroundColor: '#f5f5f5' }}>
        <Typography variant="subtitle2" gutterBottom>
          Current Database: <strong>{state.currentDatabase.name}</strong>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Shift Duration: {state.currentDatabase.shift_duration}h •
          Files will be processed and appended to this database
        </Typography>
      </Paper>

      {/* Drag and Drop Zone */}
      <Paper
        elevation={dragActive ? 4 : 2}
        sx={{
          p: 4,
          mb: 3,
          border: dragActive ? "2px dashed #1976d2" : "2px dashed #ccc",
          backgroundColor: dragActive ? "#e3f2fd" : "#fafafa",
          textAlign: "center",
          cursor: "pointer",
          transition: "all 0.3s ease",
          "&:hover": {
            backgroundColor: "#f5f5f5",
            borderColor: "#1976d2",
          },
        }}
        onDragEnter={handleDragIn}
        onDragLeave={handleDragOut}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !isCheckingDuplicates && document.getElementById("file-input")?.click()}
      >
        <input
          id="file-input"
          type="file"
          multiple
          accept=".csv"
          onChange={handleFileInputChange}
          disabled={isCheckingDuplicates}
          style={{ display: "none" }}
        />

        {isCheckingDuplicates ? (
          <CircularProgress sx={{ mb: 2 }} />
        ) : (
          <CloudUploadIcon
            sx={{ fontSize: 48, color: dragActive ? "#1976d2" : "#666", mb: 2 }}
          />
        )}

        <Typography variant="h6" gutterBottom>
          {isCheckingDuplicates 
            ? "Checking for duplicates..." 
            : dragActive 
              ? "Drop CSV files here" 
              : "Drag & drop CSV files here"
          }
        </Typography>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {isCheckingDuplicates ? "Please wait..." : "or click to select files"}
        </Typography>

        <Chip
          label="CSV files only • Max 100MB per file"
          size="small"
          variant="outlined"
        />
      </Paper>

      {/* File List */}
      {state.uploadedFiles.length > 0 && (
        <Paper elevation={1} sx={{ mb: 3 }}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6">
              Uploaded Files ({state.uploadedFiles.length})
            </Typography>
          </Box>

          <Divider />

          <List>
            {state.uploadedFiles.map((file, index) => (
              <ListItem
                key={file.id}
                divider={index < state.uploadedFiles.length - 1}
                secondaryAction={
                  <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    onClick={() => handleDeleteUploadedFile(file.id)}
                    startIcon={<DeleteIcon />}
                  >
                    Delete
                  </Button>
                }
              >
                <FileIcon sx={{ mr: 2, color: "text.secondary" }} />
                <ListItemText
                  primary={file.filename}
                  secondary={
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mt: 0.5,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {formatFileSize(file.size)}
                      </Typography>
                      <Chip
                        label={file.status.toUpperCase()}
                        size="small"
                        color={
                          file.status === "uploaded"
                            ? "default"
                            : file.status === "processing"
                              ? "warning"
                              : file.status === "processed"
                                ? "success"
                                : "error"
                        }
                        variant="outlined"
                      />
                      <Typography variant="caption" color="text.secondary">
                        Uploaded: {file.uploadedAt.toLocaleTimeString()}
                      </Typography>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      )}

      {/* Action Buttons */}
      {state.uploadedFiles.length > 0 && (
        <Paper elevation={1} sx={{ p: 3, mb: 3 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Button
              variant="contained"
              color="primary"
              size="large"
              onClick={handleAnalyzeFiles}
              disabled={!canAnalyze}
              sx={{ minWidth: 140 }}
            >
              {state.isProcessing ? "Processing..." : "Analyze Files"}
            </Button>
          </Box>
        </Paper>
      )}

      {/* Processed Files History */}
      {processedFiles.length > 0 && (
        <Paper elevation={1} sx={{ mb: 3 }}>
          <Box
            sx={{
              p: 2,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Typography variant="h6">
              Database File History ({processedFiles.length})
            </Typography>
            {loadingHistory && <CircularProgress size={20} />}
          </Box>

          <Divider />

          <List>
            {processedFiles.map((file, index) => (
              <ListItem
                key={file.file_index}
                divider={index < processedFiles.length - 1}
                secondaryAction={
                  <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    onClick={() => handleDeleteProcessedFile(file.file_index, file.filename)}
                    startIcon={<DeleteIcon />}
                  >
                    Delete
                  </Button>
                }
              >
                <FileIcon sx={{ mr: 2, color: "primary.main" }} />
                <ListItemText
                  primary={file.filename}
                  secondary={
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mt: 0.5,
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {formatFileSize(file.file_size)}
                      </Typography>
                      <Chip
                        label={`${file.records_count} records`}
                        size="small"
                        color="success"
                        variant="outlined"
                      />
                      <Typography variant="caption" color="text.secondary">
                        Processed: {new Date(file.processed_at).toLocaleString()}
                      </Typography>
                    </Box>
                  }
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
    </Box>
  );
};

export default UploadTab;
