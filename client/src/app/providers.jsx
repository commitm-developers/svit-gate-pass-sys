import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "../features/auth/AuthContext.jsx";
import { useAuth } from "../features/auth/hooks/useAuth.js";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

function AuthExpiryHandler() {
  const { logout } = useAuth();

  useEffect(() => {
    window.addEventListener("auth:expired", logout);
    return () => window.removeEventListener("auth:expired", logout);
  }, [logout]);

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
