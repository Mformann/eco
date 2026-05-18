import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { randomBytes } from 'crypto';
import { writeFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';

const router = express.Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');

const ALLOWED_IMAGE = /^image\//;
const ALLOWED_VIDEO = /^video\/(mp4|webm|ogg)$/;

/** Validate video file magic bytes match the declared MIME type. */
function isValidVideo(buffer, mimetype) {
  if (!buffer || buffer.length < 12) return false;
  if (mimetype === 'video/mp4') {
    // MP4: bytes 4-7 = "ftyp"
    return buffer.length >= 8 && buffer.toString('ascii', 4, 8) === 'ftyp';
  }
  if (mimetype === 'video/webm') {
    // WebM (EBML): starts with 0x1A45DFA3
    return buffer[0] === 0x1A && buffer[1] === 0x45 && buffer[2] === 0xDF && buffer[3] === 0xA3;
  }
  if (mimetype === 'video/ogg') {
    // Ogg: starts with "OggS"
    return buffer.toString('ascii', 0, 4) === 'OggS';
  }
  return false;
}

const MAX_TOTAL_BYTES = 100 * 1024 * 1024; // 100 MB total across all files

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 5 }, // 50 MB per file, max 5 files
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE.test(file.mimetype) || ALLOWED_VIDEO.test(file.mimetype)) {
      return cb(null, true);
    }
    cb(new Error('Only image and video (mp4, webm, ogg) files are allowed'));
  },
});

// POST /api/upload
router.post('/', requireAuth, requireRole('admin', 'editor'), upload.array('images', 5), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded' });
  }

  // Enforce total upload size limit
  const totalBytes = req.files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    return res.status(413).json({ error: `Total upload size exceeds ${MAX_TOTAL_BYTES / (1024 * 1024)}MB limit` });
  }

  try {
    const baseUrl = `${req.protocol}://${req.get('host')}`;

    const urls = await Promise.all(
      req.files.map(async (file) => {
        if (ALLOWED_VIDEO.test(file.mimetype)) {
          // Validate magic bytes to prevent MIME spoofing
          if (!isValidVideo(file.buffer, file.mimetype)) {
            logger.warn(`[Upload] Rejected file: declared ${file.mimetype} but magic bytes don't match`);
            return null; // skip this file
          }
          // Videos: save as-is (no conversion)
          const ext = file.mimetype.split('/')[1];
          const filename = `${randomBytes(12).toString('hex')}.${ext}`;
          const dest = path.join(UPLOADS_DIR, filename);
          await writeFile(dest, file.buffer);
          return `${baseUrl}/uploads/${filename}`;
        }
        // Images: convert to webp
        const filename = `${randomBytes(12).toString('hex')}.webp`;
        const dest = path.join(UPLOADS_DIR, filename);
        await sharp(file.buffer).webp({ quality: 80 }).toFile(dest);
        return `${baseUrl}/uploads/${filename}`;
      })
    );

    res.json({ urls: urls.filter(Boolean) });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
