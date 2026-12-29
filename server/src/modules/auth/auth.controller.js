import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  getAuthCookieOptions,
  loginUser,
  registerStudent,
  requestPasswordReset,
  resetPassword as resetUserPassword,
  revokeSessionsForToken,
} from "./auth.service.js";
import { parseCookies } from "../../middleware/auth.middleware.js";

export async function register(req, res) {
  const result = await registerStudent(req.body);

  if (result.requiresEmailVerification) {
    return res.status(201).json({
      success: true,
      data: {
        requiresEmailVerification: true,
        email: result.email,
      },
    });
  }

  res.cookie(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions());
  return res.status(201).json({
    success: true,
    data: { user: result.user },
  });
}

export async function login(req, res) {
  const { user, token } = await loginUser(req.body);

  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function getMe(req, res) {
  res.status(200).json({
    success: true,
    data: { user: req.user },
  });
}

export async function logout(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  await revokeSessionsForToken(cookies[AUTH_COOKIE_NAME]);
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    data: {},
  });
}

export async function forgotPassword(req, res) {
  const data = await requestPasswordReset(req.body);
  res.status(200).json({
    success: true,
    data,
  });
}

export async function resetPassword(req, res) {
  const data = await resetUserPassword(req.body);
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    data,
  });
}
