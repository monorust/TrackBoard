import React, { useState, useEffect, useCallback } from "react";
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  CircularProgress,
  Chip,
  List,
  ListItem,
  ListItemText,
  Divider,
} from "@mui/material";
import {
  CloudUpload as CloudUploadIcon,
  InsertDriveFile as FileIcon,
  Delete as DeleteIcon,
} from "@mui/icons-material";
import toast from 'react-hot-toast';

import { useAppContext } from "../../context/AppContext";
import { CONFIGURABLE_METRICS, ParameterConfig } from "../../types";
import DatabaseManager from "../DatabaseManager";

// Metric display names for better UX
const METRIC_DISPLAY_NAMES: Record<string, string> = {
  EventRate: "Event Rate",
  AvgSensorRecUWB: "Avg # Rec UWB",
  SightingRate: "Sighting Rate",
  AvgAOA: "Avg AOA",
  AvgTDOA: "Avg TDOA",
  GreaterThan5Secs: "> 5 secs",
  GreaterThan10Secs: "> 10 secs",
  GreaterThan3mInX: "> 3m in X",
  GreaterThan5mInX: "> 5m in X",
  GreaterThan3mInY: "> 3m in Y",
  GreaterThan5mInY: "> 5m in Y",
  JumpsBackAndForth: "Jumps back&forth",
};



// Universal Parameters Section Component
interface UniversalParametersSectionProps {
  disabled?: boolean;
  currentDatabase: any;
}

const UniversalParametersSection: React.FC<UniversalParametersSectionProps> = ({
  disabled = false,
  currentDatabase,
}) => {
  const { state, actions } = useAppContext();

  // Parameters state
  const [parametersLoading, setParametersLoading] = useState(false);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [hasChanges, setHasChanges] = useState(false);

  // Load parameters when component mounts or when database changes
  useEffect(() => {
    if (currentDatabase) {
      loadParameters();
    }
  }, [currentDatabase]);

  const loadParameters = async () => {
    if (!currentDatabase) return;

    setParametersLoading(true);

    try {
      // Load parameters from the database
      const { getDatabaseParameters } = await import("../../services/api");
      const databaseParams = await getDatabaseParameters(currentDatabase.name);

      // Convert numbers to strings for form display
      const stringValues = Object.entries(databaseParams).reduce(
        (acc, [paramKey, value]) => {
          if (CONFIGURABLE_METRICS.includes(paramKey as any)) {
            acc[paramKey] = value.toString();
          }
          return acc;
        },
        {} as Record<string, string>
      );

      setFormValues(stringValues);
    } catch (err) {
      toast.error('Failed to load parameters');
    } finally {
      setParametersLoading(false);
    }
  };

  const validateParameterValue = (
    value: string
  ): string | null => {
    if (value === "") return null; // Allow empty during editing

    const numValue = Number(value);

    if (isNaN(numValue)) {
      return "Must be a valid number";
    }

    if (numValue < 0) {
      return "Must be non-negative";
    }

    return null;
  };

  const handleParameterChange = (paramKey: string, value: string) => {
    setFormValues((prev) => ({
      ...prev,
      [paramKey]: value,
    }));
    setHasChanges(true);
  };

  const handleSaveParameters = async () => {
    if (!currentDatabase) {
      toast.error('No database selected');
      return;
    }

    // Validate that all parameters have values and are valid numbers
    const invalidParameters = Object.entries(formValues).filter(([, value]) => {
      const numValue = Number(value);
      return (
        value === "" ||
        value === null ||
        value === undefined ||
        isNaN(numValue) ||
        numValue < 0 // Universal parameters should be non-negative
      );
    });

    if (invalidParameters.length > 0) {
      toast.error('Invalid parameters');
      return;
    }

    setParametersLoading(true);

    try {
      // Convert all form values to numbers
      const universalParameters = Object.entries(formValues).reduce(
        (acc, [paramKey, value]) => {
          acc[paramKey] = Number(value);
          return acc;
        },
        {} as Record<string, number>
      );

      // Save parameters to the database
      const { updateDatabaseParameters } = await import("../../services/api");
      await updateDatabaseParameters(currentDatabase.name, universalParameters);

      // Also update the app context for immediate UI updates
      const currentConfig = state.parameterConfig;

      // Create color rules for universal parameters
      const universalColorRules = Object.entries(universalParameters).map(
        ([paramKey, value]) => ({
          metric: paramKey,
          threshold: value,
        })
      );

      // Merge with existing configuration - universal parameters take precedence
      const mergedDefaultValues = {
        ...currentConfig.defaultValues, // Keep existing duration-specific parameters
        ...universalParameters, // Override with universal parameters
      };

      // Filter out old color rules for the same metrics and add new universal ones
      const filteredColorRules = currentConfig.colorRules.filter(
        (rule) =>
          !Object.prototype.hasOwnProperty.call(
            universalParameters,
            rule.metric
          )
      );

      const newConfig: ParameterConfig = {
        colorRules: [...filteredColorRules, ...universalColorRules],
        defaultValues: mergedDefaultValues,
      };

      // Update context to trigger report table recoloring with universal parameters
      actions.updateParameterConfig(newConfig);

      setHasChanges(false);

      // Show success toast
      toast.success('Parameters saved');
    } catch (err) {
      toast.error('Failed to save parameters');
    } finally {
      setParametersLoading(false);
    }
  };

  // Show message if no database is selected
  if (!currentDatabase) {
    return (
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
          <Typography variant="h6">Threshold Parameters</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          Please select a database to configure threshold parameters.
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
        <Typography variant="h6">Threshold Parameters</Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Set universal threshold values for database "{currentDatabase.name}" that apply across all shift durations for
        report table color coding.
      </Typography>



      {parametersLoading && Object.keys(formValues).length === 0 ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            py: 4,
          }}
        >
          <CircularProgress size={24} />
          <Typography sx={{ ml: 2 }}>Loading parameters...</Typography>
        </Box>
      ) : (
        <>
          {/* Parameters Grid */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 3,
              mb: 3,
            }}
          >
            {CONFIGURABLE_METRICS.map((metric) => {
              const validationError = validateParameterValue(
                formValues[metric] || ""
              );
              const hasError =
                validationError !== null && formValues[metric] !== "";

              return (
                <TextField
                  key={metric}
                  size="small"
                  label={METRIC_DISPLAY_NAMES[metric] || metric}
                  type="number"
                  value={formValues[metric] || ""}
                  onChange={(e) =>
                    handleParameterChange(metric, e.target.value)
                  }
                  disabled={disabled || parametersLoading}
                  error={hasError}
                  slotProps={{
                    input: {
                      inputProps: {
                        min: 0,
                        step: "any",
                      },
                    },
                  }}
                  sx={{
                    "& input[type=number]": {
                      "-moz-appearance": "textfield",
                    },
                    "& input[type=number]::-webkit-outer-spin-button": {
                      "-webkit-appearance": "none",
                      margin: 0,
                    },
                    "& input[type=number]::-webkit-inner-spin-button": {
                      "-webkit-appearance": "none",
                      margin: 0,
                    },
                  }}
                />
              );
            })}
          </Box>

          {/* Save Button */}
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            <Button
              variant="contained"
              color="primary"
              size="large"
              onClick={handleSaveParameters}
              disabled={
                !hasChanges ||
                parametersLoading ||
                disabled ||
                // Disable if any field has validation errors
                CONFIGURABLE_METRICS.some((metric) => {
                  const value = formValues[metric] || "";
                  return (
                    value !== "" &&
                    validateParameterValue(value) !== null
                  );
                })
              }
              sx={{ minWidth: 200 }}
            >
              {parametersLoading ? "Saving Parameters..." : "Save Parameters"}
            </Button>
          </Box>
        </>
      )}
    </Paper>
  );
};

// Device Mapping Section Component
interface DeviceMappingSectionProps {
  disabled?: boolean;
  currentDatabase: any;
}

const DeviceMappingSection: React.FC<DeviceMappingSectionProps> = ({
  disabled = false,
  currentDatabase,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [mappingFile, setMappingFile] = useState<File | null>(null);
  const [fileUploadedAt, setFileUploadedAt] = useState<Date | null>(null);
  const [uploadStatus, setUploadStatus] = useState<
    "idle" | "uploading" | "success" | "error"
  >("idle");
  const [currentMappingFile, setCurrentMappingFile] = useState<string | null>(null);


  // Load existing mappings on component mount
  // Load existing mapping metadata when database changes
  useEffect(() => {
    if (currentDatabase) {
      loadCurrentMappingFile();
    } else {
      setCurrentMappingFile(null);
    }
  }, [currentDatabase]);

  const loadCurrentMappingFile = async () => {
    if (!currentDatabase) return;

    try {
      const { getCurrentMappingFile } = await import("../../services/api");
      const response = await getCurrentMappingFile(currentDatabase.name);
      setCurrentMappingFile(response.current_mapping_file);
    } catch (error) {
      // Silently handle - no existing mapping is fine
      setCurrentMappingFile(null);
    }
  };

  // Helper function to format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Validate file
  const validateMappingFile = (file: File): string | null => {
    if (!file.name.toLowerCase().endsWith(".csv")) {
      return "Please select a CSV file";
    }

    if (file.size > 10 * 1024 * 1024) {
      // 10MB limit
      return "File size must be less than 10MB";
    }

    return null;
  };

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

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      const validationError = validateMappingFile(file);

      if (validationError) {
        return;
      }

      setMappingFile(file);
      setFileUploadedAt(new Date());
      setUploadStatus("idle");
    }
  }, []);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const validationError = validateMappingFile(file);

      if (validationError) {
        return;
      }

      setMappingFile(file);
      setFileUploadedAt(new Date());
      setUploadStatus("idle");
    }
  };

  const handleUploadMapping = async () => {
    if (!mappingFile || !currentDatabase) return;

    setUploadStatus("uploading");

    try {
      // Upload the CSV file to the specific database
      const { uploadDatabaseMapping } = await import("../../services/api");
      await uploadDatabaseMapping(currentDatabase.name, mappingFile);

      // Reload current mapping file to get updated information
      await loadCurrentMappingFile();

      setUploadStatus("success");

      // Show success toast
      toast.success(`Mapping saved`);

      // Clear file input
      setMappingFile(null);
      setFileUploadedAt(null);
      const fileInput = document.getElementById(
        "mapping-file-input"
      ) as HTMLInputElement;
      if (fileInput) fileInput.value = "";

      // Reset status after 3 seconds
      setTimeout(() => {
        setUploadStatus("idle");
      }, 3000);
    } catch (error) {
      setUploadStatus("error");
      toast.error('Failed to upload mapping file');

      // Reset status after showing error
      setTimeout(() => {
        setUploadStatus("idle");
      }, 3000);
    }
  };

  // Handle delete selected mapping file (before upload)
  const handleDeleteSelectedFile = () => {
    setMappingFile(null);
    setFileUploadedAt(null);
    const fileInput = document.getElementById("mapping-file-input") as HTMLInputElement;
    if (fileInput) fileInput.value = "";
    toast.success('Selected file removed');
  };

  // Handle delete current mapping file (from database)
  const handleDeleteCurrentMapping = async () => {
    if (!currentDatabase || !currentMappingFile) return;

    if (!window.confirm(`Are you sure you want to delete the current mapping file "${currentMappingFile}" from the database? This action cannot be undone.`)) {
      return;
    }

    try {
      // Call API to delete the mapping file from database
      const { deleteDatabaseMapping } = await import("../../services/api");
      await deleteDatabaseMapping(currentDatabase.name);

      // Update frontend state
      setCurrentMappingFile(null);
      toast.success('Mapping file deleted');
    } catch (error) {
      toast.error('Failed to delete mapping file');
    }
  };

  // Show message if no database is selected
  if (!currentDatabase) {
    return (
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
          <Typography variant="h6">Device Mapping</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          Please select a database to upload device mapping files.
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
        <Typography variant="h6">Device Mapping</Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Upload a CSV file to map Tag IDs to device names for database "{currentDatabase.name}".
        The CSV should contain columns: Name, Tag-ID.
      </Typography>

      {/* Drag and Drop Zone */}
      <Paper
        elevation={dragActive ? 4 : 1}
        sx={{
          p: 3,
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
        onClick={() => document.getElementById("mapping-file-input")?.click()}
      >
        <input
          id="mapping-file-input"
          type="file"
          accept=".csv"
          onChange={handleFileSelect}
          style={{ display: "none" }}
        />

        <CloudUploadIcon
          sx={{ fontSize: 40, color: dragActive ? "#1976d2" : "#666", mb: 1 }}
        />

        <Typography variant="h6" gutterBottom>
          {dragActive ? "Drop CSV file here" : "Drag & drop CSV file here"}
        </Typography>

        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          or click to select file
        </Typography>

        <Chip
          label="CSV files only • Max 10MB"
          size="small"
          variant="outlined"
        />
      </Paper>

      {/* Selected File Display */}
      {mappingFile && (
        <Paper elevation={1} sx={{ mb: 3 }}>
          <Box sx={{ p: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Selected File:
            </Typography>
          </Box>
          <Divider />
          <List>
            <ListItem
              secondaryAction={
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  onClick={handleDeleteSelectedFile}
                  startIcon={<DeleteIcon />}
                >
                  Delete
                </Button>
              }
            >
              <FileIcon sx={{ mr: 2, color: "text.secondary" }} />
              <ListItemText
                primary={mappingFile.name}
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
                      {formatFileSize(mappingFile.size)}
                    </Typography>
                    <Chip
                      label="UPLOADED"
                      size="small"
                      color="success"
                      variant="outlined"
                    />
                    {fileUploadedAt && (
                      <Typography variant="caption" color="text.secondary">
                        Uploaded: {fileUploadedAt.toLocaleTimeString()}
                      </Typography>
                    )}
                  </Box>
                }
              />
            </ListItem>
          </List>
        </Paper>
      )}



      {/* Current Mapping File Display */}
      {currentMappingFile && (
        <Paper elevation={1} sx={{ mb: 3, p: 2, backgroundColor: '#f5f5f5' }}>
          <Typography variant="subtitle2" gutterBottom>
            Current Mapping File:
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <FileIcon sx={{ color: 'primary.main' }} />
              <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                {currentMappingFile}
              </Typography>
              <Chip label="Active" size="small" color="success" />
            </Box>
            <Button
              variant="outlined"
              color="error"
              size="small"
              onClick={handleDeleteCurrentMapping}
              startIcon={<DeleteIcon />}
            >
              Delete
            </Button>
          </Box>
        </Paper>
      )}

      {/* Action Buttons */}
      <Box sx={{ display: "flex", justifyContent: "center" }}>
        <Button
          variant="contained"
          color="primary"
          size="large"
          onClick={handleUploadMapping}
          disabled={!mappingFile || disabled || uploadStatus === "uploading"}
          sx={{ minWidth: 200 }}
        >
          {uploadStatus === "uploading" ? "Processing..." : "Save Mapping"}
        </Button>
      </Box>
    </Paper>
  );
};

const MainTab: React.FC = () => {
  const { state, actions } = useAppContext();

  const handleDatabaseSelected = async (database: any) => {
    actions.setCurrentDatabase(database);

    // Clear uploaded files when switching databases to prevent mixing files from different databases
    actions.removeAllFiles();

    // Also clear backend session data to remove uploaded files from server
    try {
      const { clearSessionData } = await import("../../services/api");
      await clearSessionData();
    } catch (error) {
      console.warn("Failed to clear backend session data:", error);
    }

    if (database) {
      try {
        // Load parameters from the database and update the app context
        const { getDatabaseParameters, getDatabaseRawData, getDatabaseReportData, getDatabaseMappings } = await import("../../services/api");

        // Load database parameters
        const databaseParams = await getDatabaseParameters(database.name);

        // Create parameter config from database parameters
        const colorRules = Object.entries(databaseParams).map(([metric, threshold]) => ({
          metric,
          threshold: threshold as number,
        }));

        const parameterConfig: ParameterConfig = {
          colorRules,
          defaultValues: databaseParams,
        };

        // Update the app context with the database parameters
        actions.updateParameterConfig(parameterConfig);

        // Load ALL data immediately for instant tab switching (local app optimization)
        try {
          const [rawData, reportData, mappingsResponse] = await Promise.all([
            getDatabaseRawData(database.name),
            getDatabaseReportData(database.name),
            getDatabaseMappings(database.name)
          ]);

          // Update state with database data
          actions.setRawData(rawData);
          actions.setReportData(reportData);

          // Convert mappings to the expected format
          if (mappingsResponse.length > 0) {
            const mappingDict = mappingsResponse.reduce((acc: any, mapping: any) => {
              acc[mapping.tag_id] = mapping.device_id;
              return acc;
            }, {});
            actions.setDeviceMapping(mappingDict);
          } else {
            actions.clearDeviceMapping();
          }
        } catch (dataError) {
          // Clear data if loading fails
          actions.setRawData([]);
          actions.setReportData([]);
          actions.clearDeviceMapping();
        }
      } catch (error) {
        // If loading fails, use empty parameters and clear data
        actions.updateParameterConfig({
          colorRules: [],
          defaultValues: {},
        });
        actions.setRawData([]);
        actions.setReportData([]);
        actions.clearDeviceMapping();
      }
    } else {
      // No database selected, clear everything
      actions.updateParameterConfig({
        colorRules: [],
        defaultValues: {},
      });
      actions.setRawData([]);
      actions.setReportData([]);
      actions.clearDeviceMapping();
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      {/* Database Management Section - First Priority */}
      <DatabaseManager
        onDatabaseSelected={handleDatabaseSelected}
        currentDatabase={state.currentDatabase}
      />

      {/* Only show other sections if a database is selected */}
      {state.currentDatabase && (
        <>
          {/* Universal Parameters Section */}
          <UniversalParametersSection
            disabled={state.isProcessing}
            currentDatabase={state.currentDatabase}
          />

          {/* Device Mapping Section */}
          <DeviceMappingSection
            disabled={state.isProcessing}
            currentDatabase={state.currentDatabase}
          />
        </>
      )}
    </Box>
  );
};

export default MainTab;
