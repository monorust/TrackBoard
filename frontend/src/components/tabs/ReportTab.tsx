import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
} from "@mui/material";
import toast from 'react-hot-toast';

import { useAppContext } from "../../context/AppContext";
import { getDatabaseReportData, getDatabaseMappings, updateDatabaseReportData } from "../../services/api";
import ReportTable from "../ReportTable";

const ReportTab: React.FC = () => {
  const { state, actions } = useAppContext();
  const [loading, setLoading] = useState(false);

  // Load report data only if not already loaded for current database
  useEffect(() => {
    if (state.currentDatabase && state.reportData.length === 0) {
      loadReportData();
    } else if (!state.currentDatabase) {
      // Clear data when no database is selected
      actions.setReportData([]);
      actions.clearDeviceMapping();
    }
  }, [state.currentDatabase, state.reportData.length]);

  const loadReportData = async () => {
    if (!state.currentDatabase) return;

    setLoading(true);

    try {
      // Load both report data and device mappings from database
      const [reportData, mappingsResponse] = await Promise.all([
        getDatabaseReportData(state.currentDatabase.name),
        getDatabaseMappings(state.currentDatabase.name)
      ]);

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
    } catch (err) {
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveComment = async (rowIndex: number, comment: string) => {
    if (!state.currentDatabase) return;

    try {
      // Update the comment in the local state
      const updatedData = [...state.reportData];
      updatedData[rowIndex] = {
        ...updatedData[rowIndex],
        comment: comment
      };
      
      // Save to backend/CSV
      await updateDatabaseReportData(state.currentDatabase.name, updatedData);
      
      // Update local state after successful save
      actions.setReportData(updatedData);
      toast.success('Comment saved successfully');
    } catch (err) {
      toast.error('Failed to save comment');
    }
  };

  if (loading) {
    return (
      <Box
        sx={{
          p: 3,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 400,
        }}
      >
        <CircularProgress />
        <Typography sx={{ ml: 2 }}>Loading report data...</Typography>
      </Box>
    );
  }

  // Check if database is selected
  if (!state.currentDatabase) {
    return (
      <Box sx={{ p: 3 }}>
        <Paper elevation={2} sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            No Database Selected
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Please select a database from the Home tab to view report data.
          </Typography>
        </Paper>
      </Box>
    );
  }

  if (state.reportData.length === 0) {
    return (
      <Box sx={{ p: 3 }}>
        <Paper elevation={2} sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            No Report
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            No report data available in this database. Please upload and analyze CSV files first.
          </Typography>
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Database Info Header */}
      <Paper elevation={1} sx={{ p: 2, mb: 3, backgroundColor: '#f5f5f5' }}>
        <Typography variant="subtitle2" gutterBottom>
          Current Database: <strong>{state.currentDatabase.name}</strong>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Showing {state.reportData.length} report records
        </Typography>
      </Paper>

      <ReportTable
        data={state.reportData}
        parameterConfig={state.parameterConfig}
        deviceMapping={state.deviceMapping}
        title={`Report`}
        loading={loading}
        onSaveComment={handleSaveComment}
      />
    </Box>
  );
};

export default ReportTab;
