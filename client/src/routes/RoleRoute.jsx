import { Navigate, Outlet } from "react-router-dom";
import ForbiddenPage from "../pages/public/ForbiddenPage.jsx";
import { ROUTES } from "../constants/routes.js";
import { useAuth } from "../features/auth/hooks/useAuth.js";

export default function RoleRoute({ allowedRoles }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to={ROUTES.LOGIN} replace />;
  }

  return allowedRoles.includes(user.role) ? <Outlet /> : <ForbiddenPage />;
}
