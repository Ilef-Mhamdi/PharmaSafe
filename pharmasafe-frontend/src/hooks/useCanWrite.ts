import { useAuth } from "../context/AuthContext";

// Researchers are read-only (the backend refuses their writes with a 403).
// This only hides the buttons; the backend is what actually enforces it.
export function useCanWrite(): boolean {
  const { session } = useAuth();
  return session !== null && session.role !== "researcher";
}