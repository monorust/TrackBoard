import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  ReactNode,
} from "react";
import {
  AppState,
  AppContextType,
  UploadedFile,
  DeviceData,
  ReportData,
  ParameterConfig,
  ColorCodingConfig,
  CONFIGURABLE_METRICS,
  AppError,
  DeviceMapping,
} from "../types";

// Default universal parameter configuration with realistic threshold values
const createDefaultParameterConfig = (): ParameterConfig => {
  const colorRules: ColorCodingConfig[] = [];
  const defaultValues: Record<string, number> = {};

  // Create default universal thresholds for each metric (no duration suffixes)
  CONFIGURABLE_METRICS.forEach((metric) => {
    // Set realistic default values based on metric type
    let defaultValue = 0;
    switch (metric) {
      case "EventRate":
        defaultValue = 95;
        break;
      case "AvgSensorRecUWB":
        defaultValue = 2.5;
        break;
      case "SightingRate":
        defaultValue = 95;
        break;
      case "AvgAOA":
        defaultValue = 2;
        break;
      case "AvgTDOA":
        defaultValue = 1;
        break;
      case "GreaterThan5Secs":
        defaultValue = 4;
        break;
      case "GreaterThan10Secs":
        defaultValue = 0;
        break;
      case "GreaterThan3mInX":
        defaultValue = 8;
        break;
      case "GreaterThan5mInX":
        defaultValue = 0;
        break;
      case "GreaterThan3mInY":
        defaultValue = 8;
        break;
      case "GreaterThan5mInY":
        defaultValue = 0;
        break;
      case "JumpsBackAndForth":
        defaultValue = 0;
        break;
    }

    // Store as universal parameter (no duration suffix)
    defaultValues[metric] = defaultValue;
    colorRules.push({
      metric: metric,
      threshold: defaultValue,
    });
  });

  return { colorRules, defaultValues };
};

// Create empty parameter configuration for when no database is selected
const createEmptyParameterConfig = (): ParameterConfig => {
  return {
    colorRules: [],
    defaultValues: {},
  };
};

// Initial state - no database selected, so parameters are empty
const initialState: AppState = {
  uploadedFiles: [],
  rawData: [],
  reportData: [],
  parameterConfig: createEmptyParameterConfig(),
  shiftDuration: 0,
  currentDatabase: null,
  deviceMapping: {},
  isProcessing: false,
  error: null,
  errors: [],
};

// Action types
type AppAction =
  | { type: "ADD_FILES"; payload: UploadedFile[] }
  | { type: "REMOVE_ALL_FILES" }
  | { type: "REMOVE_FILE"; payload: string }
  | {
      type: "UPDATE_FILE_STATUS";
      payload: { fileId: string; status: UploadedFile["status"] };
    }
  | { type: "SET_RAW_DATA"; payload: DeviceData[] }
  | { type: "SET_REPORT_DATA"; payload: ReportData[] }
  | { type: "UPDATE_PARAMETER_CONFIG"; payload: ParameterConfig }
  | { type: "RESET_PARAMETER_CONFIG" }
  | { type: "SET_CURRENT_DATABASE"; payload: any }
  | { type: "SET_DEVICE_MAPPING"; payload: DeviceMapping }
  | { type: "CLEAR_DEVICE_MAPPING" }
  | { type: "SET_PROCESSING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "ADD_ERROR"; payload: Omit<AppError, "id" | "timestamp"> }
  | { type: "REMOVE_ERROR"; payload: string }
  | { type: "CLEAR_ERRORS" }
  | { type: "SET_SHIFT_DURATION"; payload: number }
  | { type: "CLEAR_SESSION" };

// Reducer function
const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case "ADD_FILES":
      return {
        ...state,
        uploadedFiles: [...state.uploadedFiles, ...action.payload],
        // Clear previous data when new files are added
        rawData: [],
        reportData: [],
        error: null,
      };

    case "REMOVE_ALL_FILES":
      return {
        ...state,
        uploadedFiles: [],
        rawData: [],
        reportData: [],
        error: null,
      };

    case "REMOVE_FILE":
      return {
        ...state,
        uploadedFiles: state.uploadedFiles.filter(file => file.id !== action.payload),
      };

    case "UPDATE_FILE_STATUS":
      return {
        ...state,
        uploadedFiles: state.uploadedFiles.map((file) =>
          file.id === action.payload.fileId
            ? { ...file, status: action.payload.status }
            : file
        ),
      };

    case "SET_RAW_DATA":
      return {
        ...state,
        rawData: action.payload,
        error: null,
      };

    case "SET_REPORT_DATA":
      return {
        ...state,
        reportData: action.payload,
        error: null,
      };

    case "UPDATE_PARAMETER_CONFIG":
      return {
        ...state,
        parameterConfig: action.payload,
      };

    case "RESET_PARAMETER_CONFIG":
      return {
        ...state,
        parameterConfig: createDefaultParameterConfig(),
      };

    case "SET_CURRENT_DATABASE":
      return {
        ...state,
        currentDatabase: action.payload,
        // Update shift duration when database is selected
        shiftDuration: action.payload ? action.payload.shift_duration : 0,
        // Reset parametdatabase changes (they'll be loaded separately)
        parameterConfig: action.payload ? state.parameterConfig : createEmptyParameterConfig(),
      };

    case "SET_DEVICE_MAPPING":
      return {
        ...state,
        deviceMapping: action.payload,
      };

    case "CLEAR_DEVICE_MAPPING":
      return {
        ...state,
        deviceMapping: {},
      };

    case "SET_PROCESSING":
      return {
        ...state,
        isProcessing: action.payload,
      };

    case "SET_ERROR":
      return {
        ...state,
        error: action.payload,
        isProcessing: false,
      };

    case "ADD_ERROR":
      const newError: AppError = {
        ...action.payload,
        id: `error-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        timestamp: new Date(),
      };
      return {
        ...state,
        errors: [...state.errors, newError],
      };

    case "REMOVE_ERROR":
      return {
        ...state,
        errors: state.errors.filter((error) => error.id !== action.payload),
      };

    case "CLEAR_ERRORS":
      return {
        ...state,
        errors: [],
      };

    case "SET_SHIFT_DURATION":
      return {
        ...state,
        shiftDuration: action.payload,
      };

    case "CLEAR_SESSION":
      return {
        ...initialState,
        parameterConfig: createEmptyParameterConfig(),
        currentDatabase: null,
      };

    default:
      return state;
  }
};

// Create context
const AppContext = createContext<AppContextType | undefined>(undefined);

// Provider component
interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Session cleanup on browser tab close and extended inactivity
  useEffect(() => {
    let inactivityTimer: NodeJS.Timeout | null = null;

    const clearBackendSession = async () => {
      try {
        // Import the API function dynamically to avoid circular imports
        const { clearSessionData } = await import("../services/api");
        await clearSessionData();
      } catch (error) {
        console.warn("Failed to clear backend session data:", error);
      }
    };

    const clearBackendSessionSync = () => {
      try {
        // Import the synchronous API function for page unload scenarios
        import("../services/api")
          .then(({ clearSessionDataSync }) => {
            clearSessionDataSync();
          })
          .catch((error) => {
            console.warn("Failed to import sync clear function:", error);
          });
      } catch (error) {
        console.warn(
          "Failed to clear backend session data synchronously:",
          error
        );
      }
    };

    const handleBeforeUnload = () => {
      // Clear session data when browser tab is closed
      dispatch({ type: "CLEAR_SESSION" });
      // Use synchronous clear for reliable delivery during page unload
      clearBackendSessionSync();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Start a timer for extended inactivity cleanup (30 minutes)
        inactivityTimer = setTimeout(async () => {
          dispatch({ type: "CLEAR_SESSION" });
          await clearBackendSession();
        }, 30 * 60 * 1000); // 30 minutes
      } else {
        // Clear the timer if tab becomes visible again
        if (inactivityTimer) {
          clearTimeout(inactivityTimer);
          inactivityTimer = null;
        }
      }
    };

    const handlePageHide = () => {
      // Additional cleanup for mobile browsers and page navigation
      dispatch({ type: "CLEAR_SESSION" });
      // Use synchronous clear for reliable delivery during page navigation
      clearBackendSessionSync();
    };

    // Register event listeners
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Cleanup function
    return () => {
      if (inactivityTimer) {
        clearTimeout(inactivityTimer);
      }
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Parameters are now handled entirely in frontend - no backend loading needed

  // Action creators
  const actions = {
    addFiles: (files: UploadedFile[]) =>
      dispatch({ type: "ADD_FILES", payload: files }),
    removeAllFiles: () => dispatch({ type: "REMOVE_ALL_FILES" }),
    removeFile: (fileId: string) => dispatch({ type: "REMOVE_FILE", payload: fileId }),
    updateFileStatus: (fileId: string, status: UploadedFile["status"]) =>
      dispatch({ type: "UPDATE_FILE_STATUS", payload: { fileId, status } }),

    setRawData: (data: DeviceData[]) =>
      dispatch({ type: "SET_RAW_DATA", payload: data }),
    setReportData: (data: ReportData[]) =>
      dispatch({ type: "SET_REPORT_DATA", payload: data }),

    updateParameterConfig: (config: ParameterConfig) =>
      dispatch({ type: "UPDATE_PARAMETER_CONFIG", payload: config }),
    resetParameterConfig: () => dispatch({ type: "RESET_PARAMETER_CONFIG" }),

    setProcessing: (processing: boolean) =>
      dispatch({ type: "SET_PROCESSING", payload: processing }),
    setError: (error: string | null) =>
      dispatch({ type: "SET_ERROR", payload: error }),

    // Enhanced error handling
    addError: (error: Omit<AppError, "id" | "timestamp">) =>
      dispatch({ type: "ADD_ERROR", payload: error }),
    removeError: (errorId: string) =>
      dispatch({ type: "REMOVE_ERROR", payload: errorId }),
    clearErrors: () => dispatch({ type: "CLEAR_ERRORS" }),

    // Shift duration
    setShiftDuration: (duration: number) =>
      dispatch({ type: "SET_SHIFT_DURATION", payload: duration }),

    // Database management
    setCurrentDatabase: (database: any) =>
      dispatch({ type: "SET_CURRENT_DATABASE", payload: database }),

    // Device mapping
    setDeviceMapping: (mapping: DeviceMapping) =>
      dispatch({ type: "SET_DEVICE_MAPPING", payload: mapping }),
    clearDeviceMapping: () => dispatch({ type: "CLEAR_DEVICE_MAPPING" }),

    clearSession: () => dispatch({ type: "CLEAR_SESSION" }),

    // Manual session clear with retry logic for UI-triggered clears
    clearSessionManual: async () => {
      dispatch({ type: "CLEAR_SESSION" });

      let retries = 3;
      while (retries > 0) {
        try {
          const { clearSessionData } = await import("../services/api");
          await clearSessionData();
          console.log("Session cleared successfully");
          return true;
        } catch (error) {
          console.warn(`Failed to clear session (${4 - retries}/3):`, error);
          retries--;
          if (retries > 0) {
            // Wait before retry with exponential backoff
            await new Promise((resolve) =>
              setTimeout(resolve, (4 - retries) * 1000)
            );
          }
        }
      }

      console.error("Failed to clear session after 3 attempts");
      return false;
    },
  };

  const contextValue: AppContextType = {
    state,
    actions,
  };

  return (
    <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>
  );
};

// Custom hook to use the context
export const useAppContext = (): AppContextType => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error("useAppContext must be used within an AppProvider");
  }
  return context;
};

export default AppContext;
