import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  getAuthCookieOptions,
  loginUser,
  registerStudent,
} from "./auth.service.js";

export async function register(req, res) {
  const user = await registerStudent(req.body);
  res.status(201).json({
    success: true,
    data: { user },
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

export async function logout(_req, res) {
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    data: {},
  });
}
