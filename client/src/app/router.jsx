import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import ProtectedRoute from "../routes/ProtectedRoute.jsx";
import RoleRoute from "../routes/RoleRoute.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import PublicLayout from "../components/layout/PublicLayout.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import { ROLES } from "../constants/roles.js";
import { ROUTES } from "../constants/routes.js";

const LandingPage = lazy(() => import("../pages/public/LandingPage.jsx"));
const FeaturesPage = lazy(() => import("../pages/public/FeaturesPage.jsx"));
const AboutPage = lazy(() => import("../pages/public/AboutPage.jsx"));
const ContactPage = lazy(() => import("../pages/public/ContactPage.jsx"));
const LoginPage = lazy(() => import("../pages/public/LoginPage.jsx"));
const RegisterPage = lazy(() => import("../pages/public/RegisterPage.jsx"));
const ForgotPasswordPage = lazy(() => import("../pages/public/ForgotPasswordPage.jsx"));
const ResetPasswordPage = lazy(() => import("../pages/public/ResetPasswordPage.jsx"));
const VerifyEmailPage = lazy(() => import("../features/email-otp/pages/VerifyEmailPage.jsx"));
const HelpPage = lazy(() => import("../pages/public/HelpPage.jsx"));
const HowItWorksPage = lazy(() => import("../pages/public/HowItWorksPage.jsx"));
const PrivacyPolicyPage = lazy(() => import("../pages/public/PrivacyPolicyPage.jsx"));
const NotFoundPage = lazy(() => import("../pages/public/NotFoundPage.jsx"));

const StudentDashboardPage = lazy(() => import("../pages/student/StudentDashboardPage.jsx"));
const ProfilePage = lazy(() => import("../pages/student/ProfilePage.jsx"));
const CreatePassPage = lazy(() => import("../pages/student/CreatePassPage.jsx"));
const HistoryPage = lazy(() => import("../pages/student/HistoryPage.jsx"));

const ScannerPage = lazy(() => import("../pages/security/ScannerPage.jsx"));
const StaffDashboardPage = lazy(() => import("../pages/security/StaffDashboardPage.jsx"));
const SecurityProfilePage = lazy(() => import("../pages/security/SecurityProfilePage.jsx"));

const AdminDashboardPage = lazy(() => import("../pages/admin/AdminDashboardPage.jsx"));
const AdminProfilePage = lazy(() => import("../pages/admin/AdminProfilePage.jsx"));
const StudentsPage = lazy(() => import("../pages/admin/StudentsPage.jsx"));
const GatePassVerifyPage = lazy(() => import("../pages/admin/GatePassVerifyPage.jsx"));
const SecurityStaffPage = lazy(() => import("../pages/admin/SecurityStaffPage.jsx"));

function PageFallback() {
  return (
    <div className="stack" role="status" aria-label="Loading page">
      <Skeleton width="40%" height="28px" />
      <Skeleton variant="card" height="140px" />
      <Skeleton variant="card" height="200px" />
    </div>
  );
}

function withSuspense(element) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  { path: ROUTES.HOME, element: withSuspense(<LandingPage />) },
  { path: "/features", element: withSuspense(<FeaturesPage />) },
  { path: "/about", element: withSuspense(<AboutPage />) },
  { path: "/contact", element: withSuspense(<ContactPage />) },
  {
    element: <PublicLayout />,
    children: [
      { path: ROUTES.LOGIN, element: withSuspense(<LoginPage />) },
      { path: ROUTES.REGISTER, element: withSuspense(<RegisterPage />) },
      { path: ROUTES.FORGOT_PASSWORD, element: withSuspense(<ForgotPasswordPage />) },
      { path: ROUTES.RESET_PASSWORD, element: withSuspense(<ResetPasswordPage />) },
      ...(import.meta.env.VITE_ENABLE_EMAIL_OTP !== "false"
        ? [{ path: ROUTES.VERIFY_EMAIL, element: withSuspense(<VerifyEmailPage />) }]
        : []),
      { path: ROUTES.HELP, element: withSuspense(<HelpPage />) },
      { path: ROUTES.HOW_IT_WORKS, element: withSuspense(<HowItWorksPage />) },
      { path: ROUTES.PRIVACY_POLICY, element: withSuspense(<PrivacyPolicyPage />) },
    ],
  },

  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            element: <RoleRoute allowedRoles={[ROLES.STUDENT]} />,
            children: [
              { path: ROUTES.STUDENT, element: withSuspense(<StudentDashboardPage />) },
              { path: ROUTES.PROFILE, element: withSuspense(<ProfilePage />) },
              { path: ROUTES.CREATE_PASS, element: withSuspense(<CreatePassPage />) },
              { path: ROUTES.HISTORY, element: withSuspense(<HistoryPage />) },
            ],
          },
          {
            element: <RoleRoute allowedRoles={[ROLES.SECURITY]} />,
            children: [
              { path: ROUTES.SECURITY, element: withSuspense(<StaffDashboardPage />) },
              { path: ROUTES.SCANNER, element: withSuspense(<ScannerPage />) },
              { path: ROUTES.SECURITY_PROFILE, element: withSuspense(<SecurityProfilePage />) },
            ],
          },
          {
            element: <RoleRoute allowedRoles={[ROLES.ADMIN]} />,
            children: [
              { path: ROUTES.ADMIN, element: withSuspense(<AdminDashboardPage />) },
              { path: ROUTES.ADMIN_PROFILE, element: withSuspense(<AdminProfilePage />) },
              {
                path: ROUTES.STUDENTS,
                element: <Navigate to={ROUTES.STUDENTS_VERIFY} replace />,
              },
              { path: ROUTES.STUDENTS_VERIFY, element: withSuspense(<StudentsPage />) },
              { path: ROUTES.GATEPASS_VERIFY, element: withSuspense(<GatePassVerifyPage />) },
              { path: ROUTES.SECURITY_STAFF, element: withSuspense(<SecurityStaffPage />) },
            ],
          },
        ],
      },
    ],
  },

  { path: "*", element: withSuspense(<NotFoundPage />) },
]);
