import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "../features/auth/AuthContext.jsx";
import { useAuth } from "../features/auth/hooks/useAuth.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

function AuthExpiryHandler() {
  const { user, logout } = useAuth();
  const client = useQueryClient();
  const isLoggingOutRef = useRef(false);
  const wasAuthenticatedRef = useRef(false);

  useEffect(() => {
    if (user) {
      wasAuthenticatedRef.current = true;
      return;
    }

    if (wasAuthenticatedRef.current) {
      wasAuthenticatedRef.current = false;
      client.clear();
    }
  }, [user, client]);

  useEffect(() => {
    const handleExpired = () => {
      if (!user || isLoggingOutRef.current) return;
      isLoggingOutRef.current = true;
      Promise.resolve(logout()).finally(() => {
        isLoggingOutRef.current = false;
      });
    };

    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, [user, logout]);

  return null;
}

export function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthExpiryHandler />
        {children}
        <Toaster
          position="top-right"
          richColors
          toastOptions={{
            style: {
              borderRadius: "16px",
              fontFamily: '"Poppins", sans-serif',
              border: "1px solid rgba(255, 255, 255, 0.75)",
              boxShadow: "0 8px 32px rgba(31, 38, 135, 0.12)",
            },
          }}
        />
      </AuthProvider>
    </QueryClientProvider>
  );
}
