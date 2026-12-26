import api from "../../services/axios.js";

export async function getQrSettings() {
  const { data } = await api.get("/settings/qr");
  return data.data;
}
