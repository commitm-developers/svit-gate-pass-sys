import { requestOtp, verifyOtp as verifyEmailOtp } from "./emailOtp.service.js";

export async function sendOtp(req, res) {
  const data = await requestOtp(req.body.email);
  res.status(200).json({
    success: true,
    data,
  });
}

export async function verifyOtp(req, res) {
  const data = await verifyEmailOtp(req.body);
  res.status(200).json({
    success: true,
    data,
  });
}
