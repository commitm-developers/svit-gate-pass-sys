import { getQrSettings } from "./settings.service.js";

export async function getQrConfig(req, res) {
  res.status(200).json({
    success: true,
    data: getQrSettings(),
  });
}
