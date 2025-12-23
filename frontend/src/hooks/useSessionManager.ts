import { useEffect, useCallback, useRef } from "react";
import { sessionStorageManager, SESSION_KEYS } from "../utils/sessionStorage";

/**
 * Custom hook for managing session lifecycle and cleanup
 * Provides utilities for session management beyond the main context
 */
export const useSessionManager = () => {
  const lastActivityRef = useRef<number>(Date.now());
  const inactivityTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Update last activity timestamp
  const updateLastActivity = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    sessionStorageManager.setItem(SESSION_KEYS.LAST_ACTIVITY, now);
  }, []);

  // Check if session has expired due to inactivity
  const isSessionExpired = useCallback(
    (maxInactivityMs: number = 30 * 60 * 1000): boolean => {
      const lastActivity = sessionStorageManager.getItem<number>(
        SESSION_KEYS.LAST_ACTIVITY,
        Date.now()
      );
      // Handle null case by using current time as fallback
      const activityTime = lastActivity ?? Date.now();
      return Date.now() - activityTime > maxInactivityMs;
    },
    []
  );

  // Clear all session data
  const clearSession = useCallback(() => {
    sessionStorageManager.clear();
    lastActivityRef.current = Date.now();
  }, []);

  // Get session info
  const getSessionInfo = useCallback(() => {
    const lastActivity = sessionStorageManager.getItem<number>(
      SESSION_KEYS.LAST_ACTIVITY,
      Date.now()
    );
    // Handle null case by using current time as fallback
    const activityTime = lastActivity ?? Date.now();
    const sessionAge = Date.now() - activityTime;
    const keys = sessionStorageManager.getAllKeys();

    return {
      lastActivity: new Date(activityTime),
      sessionAge,
      isExpired: isSessionExpired(),
      storageKeys: keys,
      keyCount: keys.length,
    };
  }, [isSessionExpired]);

  // Setup activity tracking
  useEffect(() => {
    const activityEvents = [
      "mousedown",
      "mousemove",
      "keypress",
      "scroll",
      "touchstart",
      "click",
    ];

    const handleActivity = () => {
      updateLastActivity();

      // Reset inactivity timer
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }

      // Set new inactivity timer (30 minutes)
      inactivityTimerRef.current = setTimeout(() => {
        clearSession();
      }, 30 * 60 * 1000);
    };

    // Add event listeners for user activity
    activityEvents.forEach((event) => {
      document.addEventListener(event, handleActivity, { passive: true });
    });

    // Initial activity update
    handleActivity();

    // Cleanup
    return () => {
      activityEvents.forEach((event) => {
        document.removeEventListener(event, handleActivity);
      });

      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
    };
  }, [updateLastActivity, clearSession]);

  // Setup session cleanup on page unload
  useEffect(() => {
    const handleBeforeUnload = () => {
      clearSession();
    };

    const handlePageHide = () => {
      clearSession();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        // Update last activity when tab becomes hidden
        updateLastActivity();
      } else {
        // Check if session expired while tab was hidden
        if (isSessionExpired()) {
          clearSession();
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [updateLastActivity, isSessionExpired, clearSession]);

  return {
    updateLastActivity,
    isSessionExpired,
    clearSession,
    getSessionInfo,
    lastActivity: lastActivityRef.current,
  };
};
