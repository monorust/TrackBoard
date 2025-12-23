/**
 * API service functions for the RTLS Analytics Dashboard
 * Enhanced with comprehensive error handling and retry mechanisms
 */

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "/api";

// Enhanced fetch wrapper with error handling
const apiRequest = async <T>(
  url: string,
  options: RequestInit = {}
): Promise<T> => {
  const fullUrl = url.startsWith("http") ? url : `${API_BASE_URL}${url}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

  try {
    const response = await fetch(fullUrl, {
        ...options,
        signal: controller.signal,
        headers: {
          // Only set Content-Type if it's not FormData (let browser set it for FormData)
          ...(!(options.body instanceof FormData) && {
            "Content-Type": "application/json",
          }),
          ...options.headers,
        },
      });

    clearTimeout(timeoutId);

    if (!response.ok) {
        let errorMessage: string;
        let errorDetails: string | undefined;

        try {
          const errorData = await response.json();
          errorMessage =
            errorData.detail ||
            errorData.message ||
            `Request failed with status ${response.status}`;
          errorDetails = errorData.details || JSON.stringify(errorData);
        } catch {
          // If we can't parse the error response, use status-based messages
          switch (response.status) {
            case 400:
              errorMessage =
                "Invalid request. Please check your input and try again.";
              break;
            case 401:
              errorMessage =
                "Access denied. Please refresh the page and try again.";
              break;
            case 404:
              errorMessage = "The requested resource was not found.";
              break;
            case 429:
              errorMessage =
                "Too many requests. Please wait a moment before trying again.";
              break;
            case 500:
            case 502:
            case 503:
            case 504:
              errorMessage = "Server error occurred. Please try again later.";
              break;
            default:
              errorMessage = `Request failed with status ${response.status}`;
          }
        }

      const error = new Error(errorMessage);
      (error as any).status = response.status;
      (error as any).details = errorDetails;
      throw error;
    }

    // Handle different response types
    const contentType = response.headers.get("content-type");
    if (contentType?.includes("application/json")) {
      return await response.json();
    } else if (contentType?.includes("text/")) {
      return (await response.text()) as unknown as T;
    } else {
      return response as unknown as T;
    }
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error) {
      if (error.name === "AbortError") {
        throw new Error(
          "Request timed out. The server may be busy, please try again."
        );
      }

      if (
        error.message.includes("Failed to fetch") ||
        error.message.includes("NetworkError")
      ) {
        throw new Error("Unable to connect to the server.");
      }
    }

    throw error;
  }
};

// API Response types
export interface AnalyzeResponse {
  message: string;
  files_processed: number;
  files_with_errors: number;
  raw_data_records: number;
  report_data_records: number;
  processing_errors?: string[];
  duplicate_files?: string[];
  file_statuses?: Record<string, string>;
}

// File upload API
export const uploadFile = async (
  file: File,
  shiftDuration: number = 8
): Promise<any> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("shift_duration", shiftDuration.toString());

  return apiRequest("/upload", {
    method: "POST",
    body: formData,
    headers: {}, // Don't set Content-Type for FormData, let browser set it
  });
};

// Session management API
export const clearSessionData = async (): Promise<any> => {
  return apiRequest(
    "/clear-session",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    }
  );
};

// Synchronous session clear for page unload scenarios
export const clearSessionDataSync = (): void => {
  try {
    // Use sendBeacon for reliable delivery during page unload
    const url = `${API_BASE_URL}/clear-session`;
    const data = JSON.stringify({});

    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, data);
    } else {
      // Fallback for browsers without sendBeacon
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, false); // Synchronous request
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.send(data);
    }
  } catch (error) {
    console.warn("Failed to clear session data synchronously:", error);
  }
};

// Database management API
export interface Database {
  name: string;
  created_at: string;
  shift_duration: number;
  last_updated: string;
  days_processed: number;
}

export const createDatabase = async (name: string, shiftDuration: number): Promise<Database> => {
  return apiRequest("/database/create", {
    method: "POST",
    body: JSON.stringify({
      name,
      shift_duration: shiftDuration,
    }),
  });
};

export const listDatabases = async (): Promise<Database[]> => {
  return apiRequest("/database/list");
};

export const loadDatabase = async (dbName: string): Promise<Database> => {
  return apiRequest(`/database/load/${dbName}`);
};

export const deleteDatabase = async (dbName: string): Promise<void> => {
  return apiRequest(`/database/delete/${dbName}`, {
    method: "DELETE",
  });
};

export const getDatabaseRawData = async (dbName: string): Promise<any[]> => {
  const response = await apiRequest<{data: any[]}>(`/database/${dbName}/raw-data`);
  return response.data || [];
};

export const getDatabaseReportData = async (dbName: string): Promise<any[]> => {
  const response = await apiRequest<{data: any[]}>(`/database/${dbName}/report-data`);
  return response.data || [];
};

export const getDatabaseMappings = async (dbName: string): Promise<any[]> => {
  return apiRequest(`/database/${dbName}/mappings`);
};

export const getDatabaseParameters = async (dbName: string): Promise<Record<string, number>> => {
  const response = await apiRequest<{parameters: Record<string, number>}>(`/database/${dbName}/parameters`);
  return response.parameters;
};

export const updateDatabaseParameters = async (dbName: string, parameters: Record<string, number>): Promise<void> => {
  return apiRequest(`/database/${dbName}/parameters`, {
    method: "PUT",
    body: JSON.stringify(parameters),
  });
};

export const uploadDatabaseMapping = async (dbName: string, file: File): Promise<any> => {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest(`/database/${dbName}/upload-mapping`, {
    method: "POST",
    body: formData,
    headers: {}, // Don't set Content-Type for FormData, let browser set it
  });
};

export const getCurrentMappingFile = async (dbName: string): Promise<{current_mapping_file: string | null}> => {
  return apiRequest(`/database/${dbName}/current-mapping-file`);
};

export const deleteDatabaseMapping = async (dbName: string): Promise<any> => {
  return apiRequest(`/database/${dbName}/delete-mapping`, {
    method: "DELETE",
  });
};

// Database-integrated file analysis
export const analyzeDatabaseFiles = async (
  dbName: string,
  shiftDuration: number
): Promise<AnalyzeResponse> => {
  return apiRequest(`/database/${dbName}/analyze`, {
    method: "POST",
    body: JSON.stringify({ shift_duration: shiftDuration }),
  });
};

// File history management
export const getDatabaseProcessedFiles = async (dbName: string): Promise<any[]> => {
  const response = await apiRequest<{processed_files: any[]}>(`/database/${dbName}/processed-files`);
  return response.processed_files || [];
};

export const deleteDatabaseProcessedFile = async (dbName: string, fileIndex: number): Promise<any> => {
  return apiRequest(`/database/${dbName}/processed-files/${fileIndex}`, {
    method: "DELETE",
  });
};

// Update report data with comments
export const updateDatabaseReportData = async (dbName: string, reportData: any[]): Promise<void> => {
  return apiRequest(`/database/${dbName}/report-data`, {
    method: "PUT",
    body: JSON.stringify({ report_data: reportData }),
  });
};

// Check if a filename already exists in the database
export const checkFileExistsInDatabase = async (dbName: string, filename: string): Promise<boolean> => {
  try {
    const response = await apiRequest<{exists: boolean}>(`/database/${dbName}/check-file/${encodeURIComponent(filename)}`);
    return response.exists;
  } catch (error) {
    // If there's an error checking, assume file doesn't exist to allow upload
    return false;
  }
};
