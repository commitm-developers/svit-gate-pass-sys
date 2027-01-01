import { Navigate, Outlet } from "react-router-dom";
import Loader from "../components/ui/Loader.jsx";
import { useAuth } from "../features/auth/hooks/useAuth.js";
import { ROUTES } from "../constants/routes.js";

export default function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <Loader label="Loading your account..." />;
  if (!user) return <Navigate to={ROUTES.LOGIN} replace />;
  if (
    import.meta.env.VITE_ENABLE_EMAIL_OTP !== "false" &&
    user.role === "student" &&
    user.isEmailVerified === false
  ) {
    return <Navigate to={ROUTES.VERIFY_EMAIL} replace state={{ email: user.email }} />;
  }
  return <Outlet />;
}
