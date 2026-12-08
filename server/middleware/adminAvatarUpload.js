import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Admin panel users' profile photos: uploads/admins/, images only, 3 MB. */
export const ADMIN_AVATAR_DIR = path.join(__dirname, '../uploads/admins/');

if (!fs.existsSync(ADMIN_AVATAR_DIR)) fs.mkdirSync(ADMIN_AVATAR_DIR, { recursive: true });

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);

const adminAvatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ADMIN_AVATAR_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `admin-${req.user?.userId || 'x'}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (ALLOWED.has(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Use a JPG, PNG or WebP image'), false)),
});

/** Delete an old photo we stored ourselves (never anything outside uploads/admins). */
export function removeAdminAvatarFile(profileUrl) {
  const name = String(profileUrl || '').match(/^\/uploads\/admins\/([\w.-]+)$/)?.[1];
  if (!name) return;
  fs.promises.unlink(path.join(ADMIN_AVATAR_DIR, name)).catch(() => {});
}

export default adminAvatarUpload;
