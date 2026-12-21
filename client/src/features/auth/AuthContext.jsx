import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as authApi from "./api.js";

export const AuthContext = createContext(null);

// Session state is driven by the server's httpOnly auth cookie:
// the user is restored from GET /auth/me on load (never from
// localStorage), and cleared whenever the API answers 401
// (axios dispatches "auth:expired" — see services/axios.js).
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const authGenerationRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const generation = authGenerationRef.current;

    (async () => {
      try {
        const data = await authApi.me();
        if (!cancelled && authGenerationRef.current === generation) {
          setUser(data?.user ?? null);
        }
      } catch {
        if (!cancelled && authGenerationRef.current === generation) {
          setUser(null);
        }
      } finally {
        if (!cancelled && authGenerationRef.current === generation) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      authGenerationRef.current += 1;
      setUser(null);
      setIsLoading(false);
    };
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  const applyAuthResponse = useCallback((data) => {
    const nextUser = data?.user;
    if (!nextUser) throw new Error("The server response did not include a user.");
    authGenerationRef.current += 1;
    setUser(nextUser);
    setIsLoading(false);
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
    authGenerationRef.current += 1;
    try {
      await authApi.logout();
    } catch {
      // Clearing local state below is what guarantees sign-out in the
      // UI, even if the request itself fails (e.g. already expired).
    } finally {
      setUser(null);
      setIsLoading(false);
    }
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, signIn, signUp, logout }),
    [user, isLoading, signIn, signUp, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
