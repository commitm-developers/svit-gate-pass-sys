import {
  buildGatePassExportFilter,
  getCurrentlyOutList,
  getDashboardSummary,
  getStudentStatsForUser,
  streamGatePassExportCsv,
} from "./dashboard.service.js";

export async function getAdminSummary(req, res) {
  const summary = await getDashboardSummary();

  res.status(200).json({
    success: true,
    data: summary,
  });
}

export async function getCurrentlyOut(req, res) {
  const list = await getCurrentlyOutList();

  res.status(200).json({
    success: true,
    data: list,
  });
}

export async function exportGatePassesCsv(req, res, next) {
  let filter;
  try {
    filter = buildGatePassExportFilter({
      from: req.query.from,
      to: req.query.to,
      status: req.query.status,
    });
  } catch (error) {
    return next(error);
  }

  const fromLabel = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(req.query.from || "")
    ? req.query.from
    : "all";
  const toLabel = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(req.query.to || "") ? req.query.to : "all";

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="gate-passes-${fromLabel}-${toLabel}.csv"`,
  );

  try {
    await streamGatePassExportCsv(filter, res);
  } catch (error) {
    if (res.headersSent) {
      res.end();
    } else {
      next(error);
    }
  }
}

export async function getStudentStats(req, res) {
  const stats = await getStudentStatsForUser(req.user.id);

  res.status(200).json({
    success: true,
    data: stats,
  });
}
