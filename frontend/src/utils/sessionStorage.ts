/**
 * Session storage utilities for managing temporary data
 * This provides a centralized way to handle session-based storage
 * without persistence between browser sessions
 */

export interface SessionStorageManager {
  setItem: (key: string, value: any) => void;
  getItem: <T>(key: string, defaultValue?: T) => T | null;
  removeItem: (key: string) => void;
  clear: () => void;
  getAllKeys: () => string[];
}

// Prefix for all session storage keys to avoid conflicts
const SESSION_PREFIX = 'device-monitoring-';

/**
 * Creates a session storage manager that handles serialization/deserialization
 * and provides type-safe access to session storage
 */
export const createSessionStorageManager = (): SessionStorageManager => {
  const prefixedKey = (key: string): string => `${SESSION_PREFIX}${key}`;

  return {
    setItem: (key: string, value: any): void => {
      try {
        const serializedValue = JSON.stringify(value);
        sessionStorage.setItem(prefixedKey(key), serializedValue);
      } catch (error) {
        console.warn(`Failed to save to session storage: ${key}`, error);
      }
    },

    getItem: <T>(key: string, defaultValue?: T): T | null => {
      try {
        const item = sessionStorage.getItem(prefixedKey(key));
        if (item === null) {
          return defaultValue || null;
        }
        return JSON.parse(item) as T;
      } catch (error) {
        console.warn(`Failed to read from session storage: ${key}`, error);
        return defaultValue || null;
      }
    },

    removeItem: (key: string): void => {
      try {
        sessionStorage.removeItem(prefixedKey(key));
      } catch (error) {
        console.warn(`Failed to remove from session storage: ${key}`, error);
      }
    },

    clear: (): void => {
      try {
        // Only clear items with our prefix
        const keysToRemove: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith(SESSION_PREFIX)) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(key => sessionStorage.removeItem(key));
      } catch (error) {
        console.warn('Failed to clear session storage', error);
      }
    },

    getAllKeys: (): string[] => {
      try {
        const keys: string[] = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith(SESSION_PREFIX)) {
            keys.push(key.replace(SESSION_PREFIX, ''));
          }
        }
        return keys;
      } catch (error) {
        console.warn('Failed to get session storage keys', error);
        return [];
      }
    }
  };
};

// Default session storage manager instance
export const sessionStorageManager = createSessionStorageManager();

// Session storage keys used by the application
export const SESSION_KEYS = {
  UPLOADED_FILES: 'uploaded-files',
  RAW_DATA: 'raw-data',
  REPORT_DATA: 'report-data',
  PARAMETER_CONFIG: 'parameter-config',
  DEVICE_MAPPINGS: 'device-mappings',
  PROCESSING_STATE: 'processing-state',
  ERROR_STATE: 'error-state',
  LAST_ACTIVITY: 'last-activity'
} as const;

/**
 * Utility function to check if session storage is available
 */
export const isSessionStorageAvailable = (): boolean => {
  try {
    const testKey = '__test__';
    sessionStorage.setItem(testKey, 'test');
    sessionStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
};

/**
 * Utility function to get session storage usage information
 */
export const getSessionStorageInfo = (): { used: number; available: boolean } => {
  if (!isSessionStorageAvailable()) {
    return { used: 0, available: false };
  }

  try {
    let used = 0;
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(SESSION_PREFIX)) {
        const value = sessionStorage.getItem(key);
        if (value) {
          used += key.length + value.length;
        }
      }
    }
    return { used, available: true };
  } catch {
    return { used: 0, available: false };
  }
};