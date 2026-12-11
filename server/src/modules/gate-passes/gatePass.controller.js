import { createPassForStudent } from "./gatePass.service.js";

export async function createPass(req, res) {
  const { pass, qrToken } = await createPassForStudent({
    studentId: req.user.id,
    purpose: req.body.purpose,
    outTime: req.body.outTime,
    inTime: req.body.inTime,
  });

  res.status(201).json({
    success: true,
    data: { pass, qrToken },
  });
}
