import {
  confirmEntryForScan,
  confirmExitForScan,
  searchPassForScan,
  verifyPassForScan,
} from "./scan.service.js";

export async function verifyPass(req, res) {
  const card = await verifyPassForScan({
    code: req.body.code,
    guardId: req.user.id,
    ipAddress: req.ip || null,
  });

  res.status(200).json({
    success: true,
    data: card,
  });
}

export async function confirmExit(req, res) {
  const result = await confirmExitForScan({
    code: req.body.code,
    guardId: req.user.id,
    ipAddress: req.ip || null,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function confirmEntry(req, res) {
  const result = await confirmEntryForScan({
    code: req.body.code,
    guardId: req.user.id,
    ipAddress: req.ip || null,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function searchPass(req, res) {
  const card = await searchPassForScan({
    query: req.body.query,
    guardId: req.user.id,
    ipAddress: req.ip || null,
  });

  res.status(200).json({
    success: true,
    data: card,
  });
}
