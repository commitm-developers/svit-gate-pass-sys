import { getStudentProfile, updateStudentProfile } from "./profile.service.js";

export async function getProfile(req, res) {
  const profile = await getStudentProfile(req.user.id);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function updateProfile(req, res) {
  const profile = await updateStudentProfile(req.user.id, req.body);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}
