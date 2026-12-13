import {
  createSecurityAccount,
  deactivateSecurityAccount,
  getSecurityDetailById,
  getStudentDetailById,
  listSecurityAccounts,
  listStudentAccounts,
  resetSecurityPassword,
  verifyStudentProfile,
} from "./admin.service.js";
import { listSecurityQuerySchema, listStudentsQuerySchema } from "./admin.validator.js";

export async function createSecurity(req, res) {
  const user = await createSecurityAccount(req.body);
  res.status(201).json({
    success: true,
    data: { user },
  });
}

export async function listSecurity(req, res) {
  const query = listSecurityQuerySchema.parse(req.query);
  const result = await listSecurityAccounts(query);
  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function deactivateSecurity(req, res) {
  const user = await deactivateSecurityAccount(req.params.id);
  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function getSecurityDetail(req, res) {
  const security = await getSecurityDetailById(req.params.id);
  res.status(200).json({
    success: true,
    data: { security },
  });
}

export async function resetSecurityPasswordHandler(req, res) {
  const user = await resetSecurityPassword(req.params.id, req.body);
  res.status(200).json({
    success: true,
    data: { user },
  });
}

export async function listStudents(req, res) {
  const query = listStudentsQuerySchema.parse(req.query);
  const result = await listStudentAccounts(query);
  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function getStudentDetail(req, res) {
  const student = await getStudentDetailById(req.params.id);
  res.status(200).json({
    success: true,
    data: { student },
  });
}

export async function verifyStudent(req, res) {
  const student = await verifyStudentProfile(req.params.id, req.user.id, req.body);
  res.status(200).json({
    success: true,
    data: { student },
  });
}
