import React, { useState } from "react";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Collapse,
  Typography,
  Chip,
  Stack,
} from "@mui/material";
import {
  Refresh as RefreshIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
} from "@mui/icons-material";
import { AppError } from "../types";

interface ErrorDisplayProps {
  error: AppError;
  onDismiss?: (errorId: string) => void;
  onRetry?: (errorId: string) => void;
  showDetails?: boolean;
  compact?: boolean;
}

/**
 * Enhanced error display component with retry functionality and detailed information
 */
const ErrorDisplay: React.FC<ErrorDisplayProps> = ({
  error,
  onDismiss,
  onRetry,
  showDetails = false,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  const getSeverity = (type: AppError["type"]) => {
    switch (type) {
      case "validation":
        return "error";
      case "processing":
        return "error";
      case "file":
        return "warning";
      default:
        return "error";
    }
  };

  const getIcon = (type: AppError["type"]) => {
    switch (type) {
      case "validation":
        return <ErrorIcon />;
      case "processing":
        return <ErrorIcon />;
      case "file":
        return <InfoIcon />;
      default:
        return <ErrorIcon />;
    }
  };

  const getTypeLabel = (type: AppError["type"]) => {
    switch (type) {
      case "validation":
        return "Validation Error";
      case "processing":
        return "Processing Error";
      case "file":
        return "File Error";
      default:
        return "Error";
    }
  };

  const severity = getSeverity(error.type);

  if (compact) {
    return (
      <Alert
        severity={severity}
        onClose={onDismiss ? () => onDismiss(error.id) : undefined}
        action={
          error.retryable && onRetry ? (
            <Button
              color="inherit"
              size="small"
              onClick={() => onRetry(error.id)}
              startIcon={<RefreshIcon />}
            >
              Retry
            </Button>
          ) : undefined
        }
      >
        {error.message}
      </Alert>
    );
  }

  return (
    <Alert
      severity={severity}
      icon={getIcon(error.type)}
      onClose={onDismiss ? () => onDismiss(error.id) : undefined}
      sx={{ mb: 2 }}
    >
      <AlertTitle>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          {getTypeLabel(error.type)}
          <Chip
            label={error.type.toUpperCase()}
            size="small"
            variant="outlined"
            color={severity}
          />
          {error.retryable && (
            <Chip
              label="RETRYABLE"
              size="small"
              variant="outlined"
              color="info"
            />
          )}
        </Box>
      </AlertTitle>

      <Typography variant="body2" sx={{ mb: 1 }}>
        {error.message}
      </Typography>

      {error.context && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", mb: 1 }}
        >
          Context: {error.context}
        </Typography>
      )}

      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        {error.retryable && onRetry && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => onRetry(error.id)}
            color={severity}
          >
            Retry
          </Button>
        )}

        {(error.details || showDetails) && (
          <Button
            size="small"
            variant="text"
            endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            onClick={() => setExpanded(!expanded)}
            color={severity}
          >
            {expanded ? "Hide Details" : "Show Details"}
          </Button>
        )}
      </Stack>

      <Collapse in={expanded}>
        <Box
          sx={{
            mt: 2,
            p: 2,
            backgroundColor: "rgba(0, 0, 0, 0.04)",
            borderRadius: 1,
          }}
        >
          {error.details && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Error Details:
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                {error.details}
              </Typography>
            </Box>
          )}

          <Box sx={{ mb: 1 }}>
            <Typography variant="caption" color="text.secondary">
              <strong>Error ID:</strong> {error.id}
            </Typography>
          </Box>

          <Box sx={{ mb: 1 }}>
            <Typography variant="caption" color="text.secondary">
              <strong>Timestamp:</strong> {error.timestamp.toLocaleString()}
            </Typography>
          </Box>

          {error.context && (
            <Box>
              <Typography variant="caption" color="text.secondary">
                <strong>Context:</strong> {error.context}
              </Typography>
            </Box>
          )}
        </Box>
      </Collapse>
    </Alert>
  );
};

interface ErrorListProps {
  errors: AppError[];
  onDismiss?: (errorId: string) => void;
  onRetry?: (errorId: string) => void;
  onClearAll?: () => void;
  maxVisible?: number;
  compact?: boolean;
}

/**
 * Component to display a list of errors with management actions
 */
export const ErrorList: React.FC<ErrorListProps> = ({
  errors,
  onDismiss,
  onRetry,
  onClearAll,
  maxVisible = 5,
  compact = false,
}) => {
  const [showAll, setShowAll] = useState(false);

  if (errors.length === 0) {
    return null;
  }

  const visibleErrors = showAll ? errors : errors.slice(0, maxVisible);
  const hasMore = errors.length > maxVisible;

  return (
    <Box sx={{ mb: 2 }}>
      {errors.length > 1 && onClearAll && (
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            mb: 2,
          }}
        >
          <Typography variant="h6" color="error">
            {errors.length} Error{errors.length > 1 ? "s" : ""} Occurred
          </Typography>
          <Button
            size="small"
            variant="outlined"
            color="error"
            onClick={onClearAll}
          >
            Clear All
          </Button>
        </Box>
      )}

      {visibleErrors.map((error) => (
        <ErrorDisplay
          key={error.id}
          error={error}
          onDismiss={onDismiss}
          onRetry={onRetry}
          compact={compact}
        />
      ))}

      {hasMore && (
        <Box sx={{ textAlign: "center", mt: 2 }}>
          <Button
            size="small"
            variant="text"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Show Less" : `Show ${errors.length - maxVisible} More`}
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default ErrorDisplay;
