import {
  createSecurityAccount,
  deactivateSecurityAccount,
  listSecurityAccounts,
} from "./admin.service.js";
import { listSecurityQuerySchema } from "./admin.validator.js";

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
