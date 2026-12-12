import {
  getOwnStaffProfile,
  updateIdCardPhoto,
  updateOwnStaffProfile,
} from "./staffProfile.service.js";

export async function getStaffProfile(req, res) {
  const profile = await getOwnStaffProfile(req.user);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function updateStaffProfile(req, res) {
  const profile = await updateOwnStaffProfile(req.user, req.body);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function uploadIdCardPhoto(req, res) {
  const profile = await updateIdCardPhoto(req.user, req.file);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}
