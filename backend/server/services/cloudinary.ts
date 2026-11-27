import { v2 as cloudinary } from 'cloudinary';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env, isCloudinaryConfigured } from '../config/env';
import type { MediaAsset } from '../types';
import { ApiError } from '../utils/ApiError';

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageFile(file?: Express.Multer.File) {
  if (!file) return;
  if (!ALLOWED_MIMES.has(file.mimetype)) {
    throw new ApiError(400, 'Only JPG, PNG, and WEBP image files are allowed.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ApiError(400, 'Image size must be 5 MB or less.');
  }
}

/**
 * Uploads an image buffer to Cloudinary (folder: nexus-events/posters or nexus-events/avatars)
 * with width <= 1200, auto quality & format. Falls back to confined local /uploads storage in dev.
 */
export async function uploadImageBuffer(
  file: Express.Multer.File,
  folder: 'posters' | 'avatars'
): Promise<MediaAsset> {
  validateImageFile(file);

  if (isCloudinaryConfigured) {
    try {
      const result = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `nexus-events/${folder}`,
            resource_type: 'image',
            transformation: [
              { width: folder === 'avatars' ? 400 : 1200, crop: 'limit' },
              { quality: 'auto' },
              { fetch_format: 'auto' },
            ],
          },
          (error, uploadResult) => {
            if (error || !uploadResult) {
              reject(error || new Error('Cloudinary upload returned empty result'));
              return;
            }
            resolve({
              secure_url: uploadResult.secure_url,
              public_id: uploadResult.public_id,
            });
          }
        );
        stream.end(file.buffer);
      });

      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (err) {
      throw new ApiError(502, `Image upload failed: ${(err as Error).message}`);
    }
  }

  // Local fallback with strict path confinement inside LOCAL_UPLOAD_ROOT
  const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
  const safeName = `${folder}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const targetDir = path.resolve(LOCAL_UPLOAD_ROOT, folder);
  const targetPath = path.resolve(targetDir, safeName);

  if (!targetPath.startsWith(LOCAL_UPLOAD_ROOT + path.sep)) {
    throw new ApiError(400, 'Invalid upload destination.');
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetPath, file.buffer);

  return {
    url: `/uploads/${folder}/${safeName}`,
    publicId: `local:${folder}/${safeName}`,
  };
}

/**
 * Deletes a previously uploaded asset from Cloudinary or confined local /uploads directory.
 */
export async function deleteUploadedImage(publicId?: string): Promise<void> {
  if (!publicId) return;

  if (publicId.startsWith('local:')) {
    const relPath = publicId.slice('local:'.length);
    const resolved = path.resolve(LOCAL_UPLOAD_ROOT, relPath);
    if (resolved.startsWith(LOCAL_UPLOAD_ROOT + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // Ignore cleanup errors for local files
      }
    }
    return;
  }

  if (isCloudinaryConfigured) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      console.warn('Cloudinary cleanup warning:', (err as Error).message);
    }
  }
}
