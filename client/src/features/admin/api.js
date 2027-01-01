import api from "../../services/axios.js";

export async function getStudents({
  page = 1,
  limit = 20,
  search = "",
  verificationStatus = "",
} = {}) {
  const params = { page, limit };
  if (search.trim()) params.search = search.trim();
  if (verificationStatus) params.verificationStatus = verificationStatus;
  const { data } = await api.get("/admin/students", { params });
  return data.data;
}

export async function getStudentById(id) {
  const { data } = await api.get(`/admin/students/${id}`);
  return data.data;
}

export async function verifyStudentProfile(id, payload) {
  const { data } = await api.patch(`/admin/students/${id}/verification`, payload);
  return data.data;
}

export async function getSecurityStaff({ page = 1, limit = 20, isActive } = {}) {
  const params = { page, limit };
  if (typeof isActive === "boolean") params.isActive = String(isActive);
  const { data } = await api.get("/admin/security", { params });
  return data.data;
}

export async function createSecurityStaff(staff) {
  const { data } = await api.post("/admin/security", staff);
  return data.data;
}

export async function getSecurityById(id) {
  const { data } = await api.get(`/admin/security/${id}`);
  return data.data;
}

export async function resetSecurityPassword(id, payload) {
  const { data } = await api.post(`/admin/security/${id}/reset-password`, payload);
  return data.data;
}

export async function deactivateSecurityStaff(id) {
  const { data } = await api.patch(`/admin/security/${id}/deactivate`);
  return data.data;
}

export async function getAdminGatePasses({ page = 1, limit = 20, status = "" } = {}) {
  const params = { page, limit };
  if (status) params.status = status;
  const { data } = await api.get("/admin/gate-passes", { params });
  return data.data;
}

export async function decideGatePass(id, payload) {
  const { data } = await api.patch(`/admin/gate-passes/${id}/decision`, payload);
  return data.data;
}
