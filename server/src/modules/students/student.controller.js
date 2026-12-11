import { getOwnProfile, upsertOwnProfile } from "./student.service.js";

export async function getProfile(req, res) {
  const profile = await getOwnProfile(req.user);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function updateProfile(req, res) {
  const profile = await upsertOwnProfile(req.user, req.body);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}
