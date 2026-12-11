import { getDashboardSummary, getStudentStatsForUser } from "./dashboard.service.js";

export async function getAdminSummary(req, res) {
  const summary = await getDashboardSummary();

  res.status(200).json({
    success: true,
    data: summary,
  });
}

export async function getStudentStats(req, res) {
  const stats = await getStudentStatsForUser(req.user.id);

  res.status(200).json({
    success: true,
    data: stats,
  });
}
