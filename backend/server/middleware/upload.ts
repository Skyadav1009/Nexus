import multer from 'multer';
import { ApiError } from '../utils/ApiError';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      cb(new ApiError(400, 'Invalid image format. Only JPG, PNG, and WEBP are allowed.'));
      return;
    }
    cb(null, true);
  },
});
