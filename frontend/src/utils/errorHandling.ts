import { AppError } from "../types";

// File validation error messages
export const FILE_VALIDATION_ERRORS = {
  INVALID_TYPE: "Only CSV files are allowed",
  FILE_TOO_LARGE: "File size exceeds the maximum limit of 100MB",
  EMPTY_FILE: "File appears to be empty",
  CORRUPTED_FILE: "File appears to be corrupted or unreadable",
  DUPLICATE_FILE: "This file has already been uploaded",
} as const;

// Processing error messages - kept for potential future use

/**
 * Creates a standardized error object
 */
export const createError = (
  type: AppError["type"],
  message: string,
  details?: string,
  context?: string
): Omit<AppError, "id" | "timestamp"> => ({
  type,
  message,
  details,
  retryable: false,
  context,
});

/**
 * Categorizes errors based on their message and type
 */
export const categorizeError = (error: Error): AppError["type"] => {
  const message = error.message.toLowerCase();

  if (
    message.includes("validation") ||
    message.includes("invalid") ||
    message.includes("format")
  ) {
    return "validation";
  }

  if (
    message.includes("processing") ||
    message.includes("calculation") ||
    message.includes("analysis")
  ) {
    return "processing";
  }

  if (
    message.includes("file") ||
    message.includes("upload") ||
    message.includes("csv")
  ) {
    return "file";
  }

  return "general";
};

/**
 * Extracts user-friendly error message from various error types
 */
export const extractErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (error && typeof error === "object" && "message" in error) {
    return String((error as any).message);
  }

  return "An unexpected error occurred";
};

/**
 * Validates file before upload
 */
export const validateFile = (
  file: File
): { isValid: boolean; error?: string } => {
  // Check file type
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return {
      isValid: false,
      error: `${file.name}: ${FILE_VALIDATION_ERRORS.INVALID_TYPE}`,
    };
  }

  // Check file size (100MB limit)
  const maxSize = 100 * 1024 * 1024;
  if (file.size > maxSize) {
    return {
      isValid: false,
      error: `${file.name}: ${FILE_VALIDATION_ERRORS.FILE_TOO_LARGE}`,
    };
  }

  // Check if file is empty
  if (file.size === 0) {
    return {
      isValid: false,
      error: `${file.name}: ${FILE_VALIDATION_ERRORS.EMPTY_FILE}`,
    };
  }

  return { isValid: true };
};

/**
 * Validates multiple files and returns validation results
 */
export const validateFiles = (
  files: File[]
): {
  validFiles: File[];
  errors: string[];
} => {
  const validFiles: File[] = [];
  const errors: string[] = [];
  const seenFiles = new Set<string>();

  files.forEach((file) => {
    // Check for duplicates
    const fileKey = `${file.name}-${file.size}`;
    if (seenFiles.has(fileKey)) {
      errors.push(`${file.name}: ${FILE_VALIDATION_ERRORS.DUPLICATE_FILE}`);
      return;
    }
    seenFiles.add(fileKey);

    const validation = validateFile(file);
    if (validation.isValid) {
      validFiles.push(file);
    } else {
      errors.push(validation.error!);
    }
  });

  return { validFiles, errors };
};

/**
 * Formats file size for display
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

// Recovery utilities removed - not currently used
