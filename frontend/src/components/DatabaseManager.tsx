import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  IconButton,
  CircularProgress,
  Chip,
  Divider,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Folder as FolderIcon,
  Storage as StorageIcon,
} from '@mui/icons-material';
import toast from 'react-hot-toast';

import {
  listDatabases,
  createDatabase,
  loadDatabase,
  deleteDatabase,
  Database
} from '../services/api';

interface DatabaseManagerProps {
  onDatabaseSelected: (database: Database | null) => void;
  currentDatabase: Database | null;
}

const DatabaseManager: React.FC<DatabaseManagerProps> = ({
  onDatabaseSelected,
  currentDatabase,
}) => {
  const [databases, setDatabases] = useState<Database[]>([]);
  const [loading, setLoading] = useState(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newDbName, setNewDbName] = useState('');
  const [newDbShiftDuration, setNewDbShiftDuration] = useState<string>('8');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadDatabases();
  }, []);

  const loadDatabases = async () => {
    try {
      setLoading(true);

      const data = await listDatabases();
      setDatabases(data);
    } catch (err) {
      toast.error('Failed to load databases');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDatabase = async () => {
    if (!newDbName.trim()) {
      toast.error('Database name is required');
      return;
    }

    const shiftDuration = parseFloat(newDbShiftDuration);
    if (isNaN(shiftDuration) || shiftDuration <= 0) {
      toast.error('Shift duration must be positive');
      return;
    }

    try {
      setCreating(true);

      const newDatabase = await createDatabase(newDbName.trim(), shiftDuration);

      setDatabases(prev => [...prev, newDatabase]);
      setCreateDialogOpen(false);
      setNewDbName('');
      setNewDbShiftDuration('8');

      // Auto-select the newly created database
      onDatabaseSelected(newDatabase);
      
      // Show success toast
      toast.success(`Database created`);
    } catch (err) {
      toast.error('Failed to create database');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteDatabase = async (dbName: string) => {
    if (!window.confirm(`Are you sure you want to delete database "${dbName}"? This action cannot be undone.`)) {
      return;
    }

    try {
      await deleteDatabase(dbName);
      setDatabases(prev => prev.filter(db => db.name !== dbName));

      // If the deleted database was selected, clear selection
      if (currentDatabase?.name === dbName) {
        onDatabaseSelected(null);
      }
      
      toast.success(`Database deleted`);
    } catch (err) {
      toast.error('Failed to delete database');
    }
  };

  const handleLoadDatabase = async (database: Database) => {
    try {
      const loadedDatabase = await loadDatabase(database.name);
      onDatabaseSelected(loadedDatabase);
      toast.success(`Database loaded`);
    } catch (err) {
      toast.error('Failed to load database');
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <StorageIcon sx={{ mr: 1 }} />
          <Typography variant="h6">Database Management</Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setCreateDialogOpen(true)}
          size="small"
        >
          Create New
        </Button>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Create or load a database to store client analysis data.
      </Typography>

      {/* Database List */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
          <Typography sx={{ ml: 2 }}>Loading databases...</Typography>
        </Box>
      ) : databases.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <FolderIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h6" color="text.secondary">
            No databases found
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Create your first database to get started
          </Typography>
        </Box>
      ) : (
        <List>
          {databases.map((database, index) => (
            <React.Fragment key={database.name}>
              <ListItem
                sx={{
                  border: currentDatabase?.name === database.name ? '2px solid' : '1px solid',
                  borderColor: currentDatabase?.name === database.name ? 'primary.main' : 'divider',
                  borderRadius: 1,
                  mb: 1,
                  backgroundColor: currentDatabase?.name === database.name ? 'action.selected' : 'transparent',
                }}
              >
                <FolderIcon sx={{ mr: 2, color: 'primary.main' }} />
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="subtitle1" sx={{ fontWeight: 'medium' }}>
                        {database.name}
                      </Typography>
                      {currentDatabase?.name === database.name && (
                        <Chip label="Active" size="small" color="primary" />
                      )}
                    </Box>
                  }
                  secondary={
                    <Box sx={{ mt: 0.5 }}>
                      <Typography variant="body2" color="text.secondary">
                        Shift Duration: {database.shift_duration}h • Days: {database.days_processed}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Created: {formatDate(database.created_at)} •
                        Updated: {formatDate(database.last_updated)}
                      </Typography>
                    </Box>
                  }
                />
                <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
                  {currentDatabase?.name !== database.name && (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => handleLoadDatabase(database)}
                    >
                      Load
                    </Button>
                  )}
                  <IconButton
                    edge="end"
                    color="error"
                    onClick={() => handleDeleteDatabase(database.name)}
                    size="small"
                  >
                    <DeleteIcon />
                  </IconButton>
                </Box>
              </ListItem>
              {index < databases.length - 1 && <Divider sx={{ my: 1 }} />}
            </React.Fragment>
          ))}
        </List>
      )}

      {/* Create Database Dialog */}
      <Dialog 
        open={createDialogOpen} 
        onClose={() => setCreateDialogOpen(false)} 
        maxWidth="sm" 
        fullWidth
      >
        <DialogTitle>Create New Database</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Database Name"
            fullWidth
            variant="outlined"
            value={newDbName}
            onChange={(e) => setNewDbName(e.target.value)}
            sx={{ mb: 2 }}
          />

          <TextField
            margin="dense"
            label="Shift Duration (hours)"
            type="number"
            fullWidth
            variant="outlined"
            value={newDbShiftDuration}
            onChange={(e) => setNewDbShiftDuration(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateDatabase}
            variant="contained"
            disabled={creating || !newDbName.trim()}
          >
            {creating ? 'Creating...' : 'Create Database'}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default DatabaseManager;