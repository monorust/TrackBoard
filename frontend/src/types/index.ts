// Core data model interfaces for the RTLS Analytics Dashboard

export interface UploadedFile {
  id: string;
  filename: string;
  size: number;
  uploadedAt: Date;
  status: "uploaded" | "processing" | "processed" | "error";
}

export interface DeviceData {
  TagID: string;
  Date: string;
  Time: string;
  LocationCell: string;
  Events: number;
  Sightings: number;
  SightingRate: number;
  EventsWithMeasFrom1Sensors: number;
  EventsWithMeasFrom2Sensors: number;
  EventsWithMeasFrom3Sensors: number;
  EventsWithMeasFrom4Sensors: number;
  EventsWithMeasFrom5Sensors: number;
  EventsWithMeasFrom6Sensors: number;
  EventsWithMeasFrom7Sensors: number;
  EventsWithMeasFrom8Sensors: number;
  EventsWithAnglesFrom0Sensors: number;
  EventsWithAnglesFrom1Sensors: number;
  EventsWithAnglesFrom2Sensors: number;
  EventsWithAnglesFrom3Sensors: number;
  EventsWithAnglesFrom4Sensors: number;
  EventsWithAnglesFrom5Sensors: number;
  EventsWithAnglesFrom6Sensors: number;
  EventsWithAnglesFrom7Sensors: number;
  EventsWithAnglesFrom8Sensors: number;
  EventsWithTdoasFrom1Sensors: number;
  EventsWithTdoasFrom2Sensors: number;
  EventsWithTdoasFrom3Sensors: number;
  EventsWithTdoasFrom4Sensors: number;
  EventsWithTdoasFrom5Sensors: number;
  EventsWithTdoasFrom6Sensors: number;
  EventsWithTdoasFrom7Sensors: number;
  EventsWithTdoasFrom8Sensors: number;
  MeasurementDelayed: number;
  TagShutdowns: number;
  NoSightingsForAtLeast3s: number;
  NoSightingsForAtLeast5s: number;
  NoSightingsForAtLeast10s: number;
  JumpsFurtherThan2m: number;
  JumpsFurtherThan3m: number;
  JumpsFurtherThan5m: number;
  JumpsFurtherThan2mInX: number;
  JumpsFurtherThan3mInX: number;
  JumpsFurtherThan5mInX: number;
  JumpsFurtherThan2mInY: number;
  JumpsFurtherThan3mInY: number;
  JumpsFurtherThan5mInY: number;
  JumpsFurtherThan4mInXIn30s: number;
}

export interface ReportData {
  TagID: string;
  DeviceID: string;
  Date: string;
  LocationCell: string;
  Shift: string;
  EventRate: number;
  AvgSensorRecUWB: number; // Avg # Sensor rec. UWB
  TagShutdowns: number;
  SightingRate: number;
  AvgAOA: number; // Avg AOA
  AvgTDOA: number; // Avg TDOA
  Outages: string; // "OK" or "NOK" - gets color-coded directly
  GreaterThan5Secs: number; // > 5 secs - numeric value compared against thresholds
  GreaterThan10Secs: number; // > 10 secs - numeric value compared against thresholds
  JumpsInX: string; // "OK" or "NOK" - gets color-coded directly
  GreaterThan3mInX: number; // > 3m in x
  GreaterThan5mInX: number; // > 5m in x
  JumpsInY: string; // "OK" or "NOK" - gets color-coded directly
  GreaterThan3mInY: number; // > 3m in y
  GreaterThan5mInY: number; // > 5m in y
  JumpsBackAndForth: number; // Jumps back&forth
  DurationHours: number; // Duration(h)
  comment?: string; // Single comment field
}

export interface ColorCodingConfig {
  metric: string;
  threshold: number;
  // Green if above threshold, Red if below threshold
}

export interface ParameterConfig {
  colorRules: ColorCodingConfig[];
  defaultValues: Record<string, number>;
}

// Report columns that will have configurable color-coding thresholds
export const CONFIGURABLE_METRICS = [
  "AvgSensorRecUWB", // Avg # Sensor rec. UWB
  "AvgAOA", // Avg AOA
  "AvgTDOA", // Avg TDOA
  "EventRate", // Event Rate
  "GreaterThan5Secs", // > 5 secs
  "GreaterThan10Secs", // > 10 secs
  "GreaterThan3mInX", // > 3m in x
  "GreaterThan5mInX", // > 5m in x
  "GreaterThan3mInY", // > 3m in y
  "GreaterThan5mInY", // > 5m in y
  "JumpsBackAndForth", // Jumps back&forth
  "SightingRate", // Sighting Rate
] as const;

export type ConfigurableMetric = (typeof CONFIGURABLE_METRICS)[number];

// Application state interfaces

// Device mapping types
export interface DeviceMapping {
  [tagId: string]: string; // tagId -> deviceName mapping
}

export interface AppError {
  id: string;
  type: "validation" | "processing" | "file" | "general";
  message: string;
  details?: string;
  timestamp: Date;
  retryable: boolean;
  context?: string;
}

export interface Database {
  name: string;
  created_at: string;
  shift_duration: number;
  last_updated: string;
  days_processed: number;
}

export interface AppState {
  // File management
  uploadedFiles: UploadedFile[];

  // Data storage
  rawData: DeviceData[];
  reportData: ReportData[];

  // Configuration
  parameterConfig: ParameterConfig;
  shiftDuration: number;

  // Database management
  currentDatabase: Database | null;

  // Device mapping
  deviceMapping: DeviceMapping;

  // UI state
  isProcessing: boolean;
  error: string | null;

  // Enhanced error handling
  errors: AppError[];
}

export interface AppContextType {
  state: AppState;
  actions: {
    // File management
    addFiles: (files: UploadedFile[]) => void;
    removeAllFiles: () => void;
    removeFile: (fileId: string) => void;
    updateFileStatus: (fileId: string, status: UploadedFile["status"]) => void;

    // Data management
    setRawData: (data: DeviceData[]) => void;
    setReportData: (data: ReportData[]) => void;

    // Configuration
    updateParameterConfig: (config: ParameterConfig) => void;
    resetParameterConfig: () => void;
    setShiftDuration: (duration: number) => void;

    // Device mapping
    setDeviceMapping: (mapping: DeviceMapping) => void;
    clearDeviceMapping: () => void;

    // UI state
    setProcessing: (processing: boolean) => void;
    setError: (error: string | null) => void;

    // Enhanced error handling
    addError: (error: Omit<AppError, "id" | "timestamp">) => void;
    removeError: (errorId: string) => void;
    clearErrors: () => void;

    // Database management
    setCurrentDatabase: (database: Database | null) => void;

    // Session management
    clearSession: () => void;
    clearSessionManual: () => Promise<boolean>;
  };
}
