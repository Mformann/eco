import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Wrapper for B2B-only routes.
 * - Waits for auth loading to finish
 * - Redirects unauthenticated users to the login page
 * - Redirects authenticated non-B2B users back to /account
 * Backend additionally enforces B2B access via `requireB2B` middleware, so
 * this is a UX convenience, not a security boundary.
 */
export default function B2BGuard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isB2B) return <Navigate to="/account" replace />;
  return children;
}
