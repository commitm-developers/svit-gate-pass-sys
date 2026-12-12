import { getStudentStatsForUser } from "./dashboard.service.js";

export async function getStudentStats(req, res) {
  const stats = await getStudentStatsForUser(req.user.id);

  res.status(200).json({
    success: true,
    data: stats,
  });
}
