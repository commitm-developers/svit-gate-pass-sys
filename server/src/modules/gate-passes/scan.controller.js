import { confirmExitForScan, verifyPassForScan } from "./scan.service.js";

export async function verifyPass(req, res) {
  const card = await verifyPassForScan({ code: req.body.code });

  res.status(200).json({
    success: true,
    data: card,
  });
}

export async function confirmExit(req, res) {
  const result = await confirmExitForScan({ code: req.body.code, guardId: req.user.id });

  res.status(200).json({
    success: true,
    data: result,
  });
}
