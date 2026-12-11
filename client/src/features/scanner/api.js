import api from "../../services/axios.js";

// Unwrap the standard { success, data } envelope, like auth/api.js,
// so callers receive the payload directly.
export async function verifyPass(code) {
  const { data } = await api.post("/gate-passes/verify", { code });
  return data.data;
}

export async function confirmExit(code) {
  const { data } = await api.post("/gate-passes/verify/exit", { code });
  return data.data;
}

export async function confirmEntry(code) {
  const { data } = await api.post("/gate-passes/verify/entry", { code });
  return data.data;
}

export async function searchPass(query) {
  const { data } = await api.post("/gate-passes/verify/search", { query });
  return data.data;
}

export async function searchStudent(query) {
  const { data } = await api.get("/students/search", { params: { query } });
  return data.data;
}
