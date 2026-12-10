import { registerStudent } from "./auth.service.js";

export async function register(req, res) {
  const user = await registerStudent(req.body);
  res.status(201).json({
    success: true,
    data: { user },
  });
}
