import { verifyPassForScan } from "./scan.service.js";

export async function verifyPass(req, res) {
  const card = await verifyPassForScan({ code: req.body.code });

  res.status(200).json({
    success: true,
    data: card,
  });
}
