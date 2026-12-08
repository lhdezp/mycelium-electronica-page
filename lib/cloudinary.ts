import "server-only";
import { v2 as cloudinary } from "cloudinary";

const configured =
  Boolean(process.env.CLOUDINARY_CLOUD_NAME) &&
  Boolean(process.env.CLOUDINARY_API_KEY) &&
  Boolean(process.env.CLOUDINARY_API_SECRET);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export function isCloudinaryConfigured() {
  return configured;
}

export type UploadResult = { url: string; publicId: string; width?: number; height?: number };

export async function uploadImageBuffer(
  buffer: Buffer,
  folder = "mycelium",
): Promise<UploadResult> {
  if (!configured) {
    throw new Error("Cloudinary no está configurado. Revisa las variables de entorno.");
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("La subida a Cloudinary falló."));
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
        });
      },
    );
    stream.end(buffer);
  });
}

export async function destroyImage(publicId: string) {
  if (!configured || !publicId) return;
  await cloudinary.uploader.destroy(publicId).catch(() => undefined);
}
