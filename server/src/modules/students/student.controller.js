import {
  getOwnProfile,
  updateHostelCertificate,
  updateLivePhoto,
  upsertOwnProfile,
  verifyFeeReceipt,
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

export async function verifyFeeReceiptUpload(req, res) {
  const result = await verifyFeeReceipt(req.user, req.file);

  res.status(200).json({
    success: true,
    data: { verification: result },
  });
}
