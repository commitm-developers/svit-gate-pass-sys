import api from "../../services/axios.js";

// Unwrap the standard { success, data } envelope so callers receive
// the stats payload ({ totals, weeklySeries, monthlySeries, timeline }).
export async function getDashboardStats() {
  const { data } = await api.get("/dashboard/student/stats");
  return data.data;
}
