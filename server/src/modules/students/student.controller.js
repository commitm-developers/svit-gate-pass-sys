import {
  getOwnProfile,
  submitForVerification,
  updateFeeReceipt,
  updateHostelCertificate,
  updateLivePhoto,
  upsertOwnProfile,
} from "./student.service.js";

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

export async function uploadLivePhoto(req, res) {
  const profile = await updateLivePhoto(req.user, req.file);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function uploadHostelCertificate(req, res) {
  const profile = await updateHostelCertificate(req.user, req.file);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function uploadFeeReceiptFile(req, res) {
  const profile = await updateFeeReceipt(req.user, req.file);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}

export async function submitProfileVerification(req, res) {
  const profile = await submitForVerification(req.user);
  res.status(200).json({
    success: true,
    data: { profile },
  });
}
