import { v2 as cloudinary } from "cloudinary";
import { env } from "./env.js";

export function isCloudinaryConfigured(config = env.cloudinary) {
  return Boolean(config?.cloudName && config?.apiKey && config?.apiSecret);
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

export { cloudinary };
