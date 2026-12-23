const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  listRankLifts,
  createRankLift,
  deleteRankLift,
  listCompetitionLifts,
  getCompetitionLeaderboard,
  getCompetitionLiftById,
  submitCompetitionLift,
  reviewCompetitionLift,
  deleteCompetitionLift,
} = require('../controllers/lift.controller');

const uploadDir = process.env.VIDEO_UPLOAD_DIR || '/mnt/storage/videos';
const ALLOWED_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdir(uploadDir, { recursive: true }, (err) => {
      if (err) return cb(err);
      return cb(null, uploadDir);
    });
  },
  filename: (req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : '.mp4';
    const unique = crypto.randomBytes(8).toString('hex');
    cb(null, `lift-${Date.now()}-${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = typeof file.mimetype === 'string' ? file.mimetype : '';
    const mimeOk = mime.startsWith('video/') || mime === 'application/octet-stream';
    if (!ALLOWED_EXTENSIONS.has(ext) || !mimeOk) {
      return cb(new Error('Only video files (.mp4, .mov, .webm, .mkv, .m4v) are allowed'));
    }
    return cb(null, true);
  },
});

function handleVideoUpload(req, res, next) {
  upload.single('video')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Video file exceeds the 100 MB size limit'
          : err.message;
      return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        success: false,
        message,
      });
    }
    return res.status(400).json({ success: false, message: err.message });
  });
}

const router = express.Router();

router.use(requireAuth);

// Personal rank lifts (private)
router.get('/rank', listRankLifts);
router.post('/rank', createRankLift);
router.delete('/rank/:id', deleteRankLift);

// Competition lifts (leaderboard route must stay above :id)
router.get('/competition/leaderboard', getCompetitionLeaderboard);
router.get('/competition', listCompetitionLifts);
router.get('/competition/:id', getCompetitionLiftById);
router.post('/competition', handleVideoUpload, submitCompetitionLift);
router.patch(
  '/competition/:id/review',
  requireRole('coach', 'admin'),
  reviewCompetitionLift
);
router.delete('/competition/:id', deleteCompetitionLift);

module.exports = router;