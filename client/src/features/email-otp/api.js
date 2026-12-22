import api from "../../services/axios.js";

export async function sendOtp(email) {
  const { data } = await api.post("/auth/email-otp/send-otp", { email });
  return data.data;
}

export async function verifyOtp({ email, otp }) {
  const { data } = await api.post("/auth/email-otp/verify-otp", { email, otp });
  return data.data;
}
