// File uploads, stored on disk in server/uploads and served at /uploads/*.
//  POST /api/uploads        product images (seller/admin)
//  POST /api/uploads/media  photos and voice notes for chat and reviews (any logged-in user)
import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { badRequest } from '../utils/index.js';

const IMAGE = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
// Browsers record voice as webm/ogg (Chrome, Firefox) or mp4/aac (Safari)
const AUDIO = {
  'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/aac': '.aac',
  'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'video/webm': '.webm',
};
const MB = 1024 * 1024;
const IMAGE_MAX = 5 * MB;
const AUDIO_MAX = 10 * MB;
const baseType = (mime = '') => mime.split(';')[0].trim().toLowerCase(); // "audio/webm;codecs=opus" -> "audio/webm"

const mediaDir = path.join(config.uploadDir, 'media');
fs.mkdirSync(mediaDir, { recursive: true });

const storage = (dir, types) => multer.diskStorage({
  destination: dir,
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${types[baseType(file.mimetype)]}`),
});

const productUpload = multer({
  storage: storage(config.uploadDir, IMAGE),
  limits: { fileSize: 3 * MB },
  fileFilter: (_req, file, cb) => (IMAGE[baseType(file.mimetype)] ? cb(null, true) : cb(badRequest('Upload a JPG, PNG, WebP or GIF image.'))),
});

const mediaUpload = multer({
  storage: storage(mediaDir, { ...IMAGE, ...AUDIO }),
  limits: { fileSize: AUDIO_MAX },
  fileFilter: (_req, file, cb) => {
    const t = baseType(file.mimetype);
    return IMAGE[t] || AUDIO[t] ? cb(null, true) : cb(badRequest('Send a photo (JPG, PNG, WebP, GIF) or an audio clip (WebM, OGG, M4A, MP3, WAV).'));
  },
});

// Stops one account from filling the disk
const mediaLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: config.isTest ? 1000 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many uploads. Wait a few minutes and try again.' },
});

const r = Router();

r.post('/', requireRole('seller', 'admin'), productUpload.single('image'), (req, res) => {
  if (!req.file) throw badRequest('Choose an image to upload.');
  res.status(201).json({ url: `/uploads/${path.basename(req.file.path)}` });
});

r.post('/media', requireAuth, mediaLimiter, mediaUpload.single('file'), (req, res) => {
  if (!req.file) throw badRequest('Choose a photo or audio file.');
  const kind = IMAGE[baseType(req.file.mimetype)] ? 'image' : 'audio';
  if (kind === 'image' && req.file.size > IMAGE_MAX) {
    fs.rmSync(req.file.path, { force: true });
    throw badRequest('Photos must be 5 MB or smaller.');
  }
  res.status(201).json({ url: `/uploads/media/${path.basename(req.file.path)}`, kind, size: req.file.size });
});

export default r;
