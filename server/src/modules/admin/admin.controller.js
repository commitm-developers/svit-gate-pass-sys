import { env } from "../../config/env.js";
import {
  createSecurityAccount,
  deactivateSecurityAccount,
  decideGatePassRequest,
  getSecurityDetailById,
  getStudentDetailById,
  getStudentDocumentStream,
  listAdminGatePasses,
  listSecurityAccounts,
  listStudentAccounts,
  resetSecurityPassword,
  verifyStudentProfile,
} from "./admin.service.js";
import {
  listAdminGatePassesQuerySchema,
  listSecurityQuerySchema,
  listStudentsQuerySchema,
} from "./admin.validator.js";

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

export async function viewStudentDocument(req, res) {
  const { buffer, contentType } = await getStudentDocumentStream(req.params.id, req.params.docType);
  const frameAncestors = ["'self'", ...env.corsOrigins].join(" ");
  res.removeHeader("X-Frame-Options");
  res.setHeader("Content-Security-Policy", `default-src 'self'; frame-ancestors ${frameAncestors}`);
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", "inline");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.status(200).send(buffer);
}

export async function listGatePassRequests(req, res) {
  const query = listAdminGatePassesQuerySchema.parse(req.query);
  const result = await listAdminGatePasses(query);
  res.status(200).json({
    success: true,
    data: result,
  });
}

export async function decideGatePass(req, res) {
  const result = await decideGatePassRequest({
    passId: req.params.id,
    adminUserId: req.user.id,
    decision: req.body.decision,
    reason: req.body.reason,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
}
