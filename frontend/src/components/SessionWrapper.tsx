import React from 'react';
import { useSessionManager } from '../hooks/useSessionManager';

interface SessionWrapperProps {
  children: React.ReactNode;
}

/**
 * SessionWrapper component that manages session lifecycle
 * This component uses the useSessionManager hook to handle:
 * - Automatic session cleanup on browser tab close
 * - Inactivity-based session expiration
 * - Activity tracking for session management
 */
export const SessionWrapper: React.FC<SessionWrapperProps> = ({ children }) => {
  // Initialize session management
  useSessionManager();

  // Simply render children - the hook handles all session management
  return <>{children}</>;
};

export default SessionWrapper;