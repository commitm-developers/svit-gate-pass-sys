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
