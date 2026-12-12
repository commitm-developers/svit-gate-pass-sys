import api from "../../services/axios.js";

// The API wraps payloads in { success, data }; these helpers unwrap
// one level so callers receive the data object directly ({ user }).
// Auth itself is the httpOnly cookie the server sets — JavaScript
// never sees or stores the token.
export async function login(credentials) {
  const { data } = await api.post("/auth/login", credentials);
  return data.data;
}

export async function register(details) {
  const { data } = await api.post("/auth/register", details);
  return data.data;
}

export async function me() {
  const { data } = await api.get("/auth/me");
  return data.data;
}

export async function logout() {
  const { data } = await api.post("/auth/logout");
  return data.data;
}

export async function forgotPassword(email) {
  const { data } = await api.post("/auth/forgot-password", { email });
  return data.data;
}

export async function resetPassword({ token, password }) {
  const { data } = await api.post("/auth/reset-password", { token, password });
  return data.data;
}
