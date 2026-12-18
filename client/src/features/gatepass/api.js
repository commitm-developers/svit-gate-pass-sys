import api from "../../services/axios.js";

// Unwrap the standard { success, data } envelope (see auth/api.js).
export async function getPasses(params) {
  const { data } = await api.get("/gate-passes", { params });
  return data.data;
}

export async function getPassById(passId) {
  const { data } = await api.get(`/gate-passes/${passId}`);
  return data.data;
}

export async function createPass(request) {
  const { data } = await api.post("/gate-passes", request);
  return data.data;
}

export async function cancelPass(passId) {
  const { data } = await api.post(`/gate-passes/${passId}/cancel`);
  return data.data;
}
