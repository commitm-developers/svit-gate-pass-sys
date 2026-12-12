import {
  cancelPassForUser,
  createPassForStudent,
  getPassForUser,
  listPassesForUser,
} from "./gatePass.service.js";
import { listPassQuerySchema } from "./gatePass.validator.js";

export async function createPass(req, res) {
  const { pass, qrToken } = await createPassForStudent({
    studentId: req.user.id,
    purpose: req.body.purpose,
    destination: req.body.destination,
    outTime: req.body.outTime,
    inTime: req.body.inTime,
  });

  res.status(201).json({
    success: true,
    data: { pass, qrToken },
  });
}

export async function listPasses(req, res) {
  const query = listPassQuerySchema.parse(req.query);
  const data = await listPassesForUser({
    requesterId: req.user.id,
    role: req.user.role,
    status: query.status,
    from: query.from,
    to: query.to,
    page: query.page,
    limit: query.limit,
    studentId: query.student,
  });

  res.status(200).json({
    success: true,
    data,
  });
}

export async function getPass(req, res) {
  const pass = await getPassForUser({
    requesterId: req.user.id,
    role: req.user.role,
    passId: req.params.id,
  });

  res.status(200).json({
    success: true,
    data: { pass },
  });
}

export async function cancelPass(req, res) {
  const pass = await cancelPassForUser({
    requesterId: req.user.id,
    role: req.user.role,
    passId: req.params.id,
  });

  res.status(200).json({
    success: true,
    data: { pass },
  });
}
