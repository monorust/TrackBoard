import React, { useState, useEffect } from "react";
import { Box, Typography, Paper, CircularProgress } from "@mui/material";
import toast from 'react-hot-toast';

import { useAppContext } from "../../context/AppContext";
import { getDatabaseRawData } from "../../services/api";
import RawDataTable from "../RawDataTable";

const RawDataTab: React.FC = () => {
  const { state, actions } = useAppContext();
  const [loading, setLoading] = useState(false);

  // Load raw data only if not already loaded for current database
  useEffect(() => {
    if (state.currentDatabase && state.rawData.length === 0) {
      loadRawData();
    } else if (!state.currentDatabase) {
      // Clear data when no database is selected
      actions.setRawData([]);
    }
  }, [state.currentDatabase, state.rawData.length]);

  const loadRawData = async () => {
    if (!state.currentDatabase) return;

    setLoading(true);

    try {
      const rawData = await getDatabaseRawData(state.currentDatabase.name);
      actions.setRawData(rawData);
    } catch (err) {
      toast.error('Failed to load raw data');
    } finally {
      setLoading(false);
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
        <Typography sx={{ ml: 2 }}>Loading raw data...</Typography>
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
            Please select a database from the Home tab to view raw data.
          </Typography>
        </Paper>
      </Box>
    );
  }

  if (state.rawData.length === 0) {
    return (
      <Box sx={{ p: 3 }}>
        <Paper elevation={2} sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            No Raw Data
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            No raw data available in this database. Please upload and analyze CSV files first.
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
          Showing {state.rawData.length} raw data records
        </Typography>
      </Paper>

      <RawDataTable
        data={state.rawData}
        title={`Raw Data`}
        loading={loading}
      />
    </Box>
  );
};

export default RawDataTab;
