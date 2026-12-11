import { createContext, useCallback, useEffect, useMemo, useState } from "react";
import * as authApi from "./api.js";

export const AuthContext = createContext(null);

// Session state is driven by the server's httpOnly auth cookie:
// the user is restored from GET /auth/me on load (never from
// localStorage), and cleared whenever the API answers 401
// (axios dispatches "auth:expired" — see services/axios.js).
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await authApi.me();
        if (!cancelled) {
          setUser(data?.user ?? null);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const applyAuthResponse = useCallback((data) => {
    const nextUser = data?.user;
    if (!nextUser) throw new Error("The server response did not include a user.");
    setUser(nextUser);
    return nextUser;
  }, []);

  const signIn = useCallback(
    async (credentials) => applyAuthResponse(await authApi.login(credentials)),
    [applyAuthResponse],
  );

  const signUp = useCallback(
    async (details) => applyAuthResponse(await authApi.register(details)),
    [applyAuthResponse],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clearing local state below is what guarantees sign-out in the
      // UI, even if the request itself fails (e.g. already expired).
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, signIn, signUp, logout }),
    [user, isLoading, signIn, signUp, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
