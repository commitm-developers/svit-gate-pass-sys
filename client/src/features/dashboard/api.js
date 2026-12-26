import api from "../../services/axios.js";

// Unwrap the standard { success, data } envelope so callers receive
// the stats payload ({ totals, weeklySeries, monthlySeries, timeline }).
export async function getDashboardStats() {
  const { data } = await api.get("/dashboard/student/stats");
  return data.data;
}

export async function getAdminSummary() {
  const { data } = await api.get("/dashboard/admin/summary");
  return data.data;
}

export async function getCurrentlyOut() {
  const { data } = await api.get("/dashboard/admin/currently-out");
  return data.data;
}

export async function exportGatePassesCsv({ from, to, status } = {}) {
  const params = {};
  if (from) params.from = from;
  if (to) params.to = to;
  if (status) params.status = status;

  const response = await api.get("/dashboard/admin/export.csv", {
    params,
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"] || "";
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  return {
    blob: response.data,
    filename: match?.[1] || "gate-passes-export.csv",
  };
}
