import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { apiGet, apiPost } from "../api/client";
import type { User } from "../api/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Extract a User from an API response that might be in either shape:
 *  - New backend: { data: { id, name, email, role, ... } } → apiGet unwraps to { id, name, ... }
 *  - Old backend: { user: { id, name, email, role, ... } } → apiGet passes through as { user: {...} }
 * This makes login resilient to backend version mismatches.
 */
function extractUser(data: unknown): User | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  // New shape: the user fields are directly on the object
  if ("id" in obj && "role" in obj) return obj as unknown as User;
  // Old shape: the user is nested under a "user" key
  if ("user" in obj && typeof obj.user === "object") return obj.user as unknown as User;
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore the session when the page is refreshed.
  useEffect(() => {
    apiGet<unknown>("/auth/me")
      .then((data) => setUser(extractUser(data)))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const data = await apiPost<unknown>("/auth/login", { email, password });
    const extracted = extractUser(data);
    if (!extracted) throw new Error("Login succeeded but the response was unexpected. Check that the backend is up to date.");
    setUser(extracted);
  };

  const logout = async () => {
    await apiPost("/auth/logout");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
