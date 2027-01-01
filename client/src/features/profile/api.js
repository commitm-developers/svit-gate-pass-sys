import api from "../../services/axios.js";

// Unwrap the standard { success, data } envelope (see auth/api.js).
export async function getProfile() {
  const { data } = await api.get("/profile");
  return data.data;
}

export async function updateProfile(profile) {
  const { data } = await api.put("/profile", profile);
  return data.data;
}

export async function submitProfileVerification() {
  const { data } = await api.post("/profile/submit-verification");
  return data.data;
}

export async function uploadLivePhoto(file) {
  const formData = new FormData();
  formData.append("photo", file);
  const { data } = await api.post("/profile/photo", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.data;
}

export async function uploadHostelCertificate(file, onProgress) {
  const formData = new FormData();
  formData.append("certificate", file);
  const { data } = await api.post("/profile/certificate", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (progressEvent) => {
      if (!onProgress || !progressEvent.total) return;
      const percent = Math.min(100, Math.round((progressEvent.loaded / progressEvent.total) * 100));
      onProgress(percent);
    },
  });
  return data.data;
}

export async function uploadFeeReceipt(file, onProgress) {
  const formData = new FormData();
  formData.append("receipt", file);
  const { data } = await api.post("/profile/fee-receipt", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (progressEvent) => {
      if (!onProgress || !progressEvent.total) return;
      const percent = Math.min(100, Math.round((progressEvent.loaded / progressEvent.total) * 100));
      onProgress(percent);
    },
  });
  return data.data;
}

export async function getStaffProfile() {
  const { data } = await api.get("/staff-profile");
  return data.data;
}

export async function updateStaffProfile(profile) {
  const { data } = await api.put("/staff-profile", profile);
  return data.data;
}

export async function uploadStaffIdCardPhoto(file, onProgress) {
  const formData = new FormData();
  formData.append("photo", file);
  const { data } = await api.post("/staff-profile/id-card-photo", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (progressEvent) => {
      if (!onProgress || !progressEvent.total) return;
      const percent = Math.min(100, Math.round((progressEvent.loaded / progressEvent.total) * 100));
      onProgress(percent);
    },
  });
  return data.data;
}
