const fs = require('fs');
const path = require('path');
const pool = require('../config/database');

const VIDEO_UPLOAD_DIR = process.env.VIDEO_UPLOAD_DIR || '/mnt/storage/videos';

const RANK_COLUMNS =
  'id, trainee_id, lift_type, weight_lifted, body_weight_at_time, estimated_1rm, rank_score, created_at';

const COMPETITION_STATUSES = new Set(['pending', 'approved', 'rejected']);

function parsePositiveInt(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function parsePositiveNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function round2(num) {
  return Math.round(num * 100) / 100;
}

function cleanupUploadedFile(file) {
  if (!file || !file.path) return;
  fs.unlink(file.path, () => {});
}

function removeStoredVideo(videoUrl) {
  if (!videoUrl || typeof videoUrl !== 'string') return;
  const fileName = path.basename(videoUrl);
  const fullPath = path.join(VIDEO_UPLOAD_DIR, fileName);
  fs.unlink(fullPath, () => {});
}

// ---------- Personal Rank Lifts (strictly private to owner) ----------

async function listRankLifts(req, res) {
  try {
    const conditions = ['trainee_id = $1'];
    const values = [req.user.id];

    if (req.query.lift_type !== undefined) {
      const liftType = String(req.query.lift_type).trim();
      if (!liftType) {
        return res.status(400).json({
          success: false,
          message: 'lift_type filter cannot be empty',
        });
      }
      values.push(liftType);
      conditions.push(`LOWER(TRIM(lift_type)) = LOWER(TRIM($${values.length}))`);
    }

    const result = await pool.query(
      `SELECT ${RANK_COLUMNS}
       FROM personal_rank_lifts
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC, id DESC`,
      values
    );

    return res.json({
      success: true,
      message: 'OK',
      data: result.rows,
    });
  } catch (err) {
    console.error('listRankLifts error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function createRankLift(req, res) {
  try {
    const body = req.body || {};
    const liftType = typeof body.lift_type === 'string' ? body.lift_type.trim() : '';

    if (!liftType || liftType.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'lift_type is required and must be 100 characters or fewer',
      });
    }

    const weightLifted = parsePositiveNumber(body.weight_lifted);
    if (!weightLifted) {
      return res.status(400).json({
        success: false,
        message: 'weight_lifted must be a positive number',
      });
    }

    let reps = 1;
    if (body.reps !== undefined) {
      const parsedReps = parsePositiveInt(body.reps);
      if (!parsedReps || parsedReps > 30) {
        return res.status(400).json({
          success: false,
          message: 'reps must be an integer between 1 and 30',
        });
      }
      reps = parsedReps;
    }

    let bodyWeight = null;
    if (body.body_weight_at_time !== undefined) {
      bodyWeight = parsePositiveNumber(body.body_weight_at_time);
      if (!bodyWeight) {
        return res.status(400).json({
          success: false,
          message: 'body_weight_at_time must be a positive number',
        });
      }
    } else {
      const userResult = await pool.query(
        'SELECT current_weight FROM users WHERE id = $1',
        [req.user.id]
      );
      if (userResult.rows.length > 0 && userResult.rows[0].current_weight > 0) {
        bodyWeight = Number(userResult.rows[0].current_weight);
      } else {
        return res.status(400).json({
          success: false,
          message:
            'body_weight_at_time is required because your profile has no current_weight set',
        });
      }
    }

    // Epley formula for multi-rep sets; raw weight for singles
    const estimated1rm = round2(
      reps === 1 ? weightLifted : weightLifted * (1 + reps / 30)
    );
    // Relative strength ratio (estimated 1RM / bodyweight)
    const rankScore = round2(estimated1rm / bodyWeight);

    const result = await pool.query(
      `INSERT INTO personal_rank_lifts
         (trainee_id, lift_type, weight_lifted, body_weight_at_time, estimated_1rm, rank_score)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${RANK_COLUMNS}`,
      [req.user.id, liftType, weightLifted, bodyWeight, estimated1rm, rankScore]
    );

    return res.status(201).json({
      success: true,
      message: 'Rank lift logged',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('createRankLift error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function deleteRankLift(req, res) {
  try {
    const liftId = parsePositiveInt(req.params.id);
    if (!liftId) {
      return res.status(400).json({ success: false, message: 'Invalid lift ID' });
    }

    const result = await pool.query(
      'DELETE FROM personal_rank_lifts WHERE id = $1 AND trainee_id = $2 RETURNING id',
      [liftId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Rank lift not found' });
    }

    return res.json({
      success: true,
      message: 'Rank lift deleted',
      data: { id: liftId },
    });
  } catch (err) {
    console.error('deleteRankLift error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

// ---------- Competition Lifts (video-verified, coach-reviewed) ----------

async function listCompetitionLifts(req, res) {
  try {
    const conditions = [];
    const values = [];

    if (req.user.role === 'trainee') {
      values.push(req.user.id);
      conditions.push(`(c.status = 'approved' OR c.trainee_id = $${values.length})`);
    }

    if (req.query.status !== undefined) {
      const status = String(req.query.status).trim().toLowerCase();
      if (!COMPETITION_STATUSES.has(status)) {
        return res.status(400).json({
          success: false,
          message: 'status must be pending, approved, or rejected',
        });
      }
      values.push(status);
      conditions.push(`c.status = $${values.length}`);
    }

    if (req.query.lift_type !== undefined) {
      const liftType = String(req.query.lift_type).trim();
      if (!liftType) {
        return res.status(400).json({
          success: false,
          message: 'lift_type filter cannot be empty',
        });
      }
      values.push(liftType);
      conditions.push(`LOWER(TRIM(c.lift_type)) = LOWER(TRIM($${values.length}))`);
    }

    if (req.query.trainee_id !== undefined) {
      const traineeId = parsePositiveInt(req.query.trainee_id);
      if (!traineeId) {
        return res.status(400).json({
          success: false,
          message: 'trainee_id must be a positive integer',
        });
      }
      values.push(traineeId);
      conditions.push(`c.trainee_id = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT c.id, c.trainee_id, u.name AS trainee_name, c.coach_id, cu.name AS coach_name,
              c.lift_type, c.weight_lifted, c.video_url, c.status, c.coach_feedback, c.created_at
       FROM competition_lifts c
       JOIN users u ON u.id = c.trainee_id
       LEFT JOIN users cu ON cu.id = c.coach_id
       ${whereClause}
       ORDER BY c.created_at DESC, c.id DESC`,
      values
    );

    return res.json({
      success: true,
      message: 'OK',
      data: result.rows,
    });
  } catch (err) {
    console.error('listCompetitionLifts error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function getCompetitionLeaderboard(req, res) {
  try {
    const conditions = [`c.status = 'approved'`];
    const values = [];

    if (req.query.lift_type !== undefined) {
      const liftType = String(req.query.lift_type).trim();
      if (!liftType) {
        return res.status(400).json({
          success: false,
          message: 'lift_type filter cannot be empty',
        });
      }
      values.push(liftType);
      conditions.push(`LOWER(TRIM(c.lift_type)) = LOWER(TRIM($${values.length}))`);
    }

    const result = await pool.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (c.trainee_id, LOWER(TRIM(c.lift_type)))
           c.id, c.trainee_id, u.name AS trainee_name, c.lift_type,
           c.weight_lifted, c.video_url, c.coach_id, c.created_at
         FROM competition_lifts c
         JOIN users u ON u.id = c.trainee_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY c.trainee_id, LOWER(TRIM(c.lift_type)), c.weight_lifted DESC, c.created_at ASC
       ) best
       ORDER BY best.weight_lifted DESC, best.created_at ASC`,
      values
    );

    return res.json({
      success: true,
      message: 'OK',
      data: result.rows,
    });
  } catch (err) {
    console.error('getCompetitionLeaderboard error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function getCompetitionLiftById(req, res) {
  try {
    const liftId = parsePositiveInt(req.params.id);
    if (!liftId) {
      return res.status(400).json({ success: false, message: 'Invalid lift ID' });
    }

    const result = await pool.query(
      `SELECT c.id, c.trainee_id, u.name AS trainee_name, c.coach_id, cu.name AS coach_name,
              c.lift_type, c.weight_lifted, c.video_url, c.status, c.coach_feedback, c.created_at
       FROM competition_lifts c
       JOIN users u ON u.id = c.trainee_id
       LEFT JOIN users cu ON cu.id = c.coach_id
       WHERE c.id = $1`,
      [liftId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Competition lift not found' });
    }

    const lift = result.rows[0];
    if (
      lift.status !== 'approved' &&
      req.user.role === 'trainee' &&
      lift.trainee_id !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this lift',
      });
    }

    return res.json({
      success: true,
      message: 'OK',
      data: lift,
    });
  } catch (err) {
    console.error('getCompetitionLiftById error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function submitCompetitionLift(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'A video file field named "video" is required',
      });
    }

    const body = req.body || {};
    const liftType = typeof body.lift_type === 'string' ? body.lift_type.trim() : '';

    if (!liftType || liftType.length > 100) {
      cleanupUploadedFile(req.file);
      return res.status(400).json({
        success: false,
        message: 'lift_type is required and must be 100 characters or fewer',
      });
    }

    const weightLifted = parsePositiveNumber(body.weight_lifted);
    if (!weightLifted) {
      cleanupUploadedFile(req.file);
      return res.status(400).json({
        success: false,
        message: 'weight_lifted must be a positive number',
      });
    }

    const videoUrl = `/videos/${req.file.filename}`;

    const result = await pool.query(
      `INSERT INTO competition_lifts (trainee_id, lift_type, weight_lifted, video_url, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING id, trainee_id, coach_id, lift_type, weight_lifted, video_url, status, coach_feedback, created_at`,
      [req.user.id, liftType, weightLifted, videoUrl]
    );

    return res.status(201).json({
      success: true,
      message: 'Competition lift submitted for review',
      data: result.rows[0],
    });
  } catch (err) {
    cleanupUploadedFile(req.file);
    console.error('submitCompetitionLift error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function reviewCompetitionLift(req, res) {
  try {
    const liftId = parsePositiveInt(req.params.id);
    if (!liftId) {
      return res.status(400).json({ success: false, message: 'Invalid lift ID' });
    }

    const body = req.body || {};
    const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
    if (status !== 'approved' && status !== 'rejected') {
      return res.status(400).json({
        success: false,
        message: 'status must be either "approved" or "rejected"',
      });
    }

    let feedback = null;
    if (body.coach_feedback !== undefined && body.coach_feedback !== null) {
      if (typeof body.coach_feedback !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'coach_feedback must be a string',
        });
      }
      feedback = body.coach_feedback.trim() || null;
    }

    const result = await pool.query(
      `UPDATE competition_lifts
       SET status = $1, coach_id = $2, coach_feedback = $3
       WHERE id = $4
       RETURNING id, trainee_id, coach_id, lift_type, weight_lifted, video_url, status, coach_feedback, created_at`,
      [status, req.user.id, feedback, liftId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Competition lift not found' });
    }

    return res.json({
      success: true,
      message: `Competition lift ${status}`,
      data: result.rows[0],
    });
  } catch (err) {
    console.error('reviewCompetitionLift error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function deleteCompetitionLift(req, res) {
  try {
    const liftId = parsePositiveInt(req.params.id);
    if (!liftId) {
      return res.status(400).json({ success: false, message: 'Invalid lift ID' });
    }

    const existingResult = await pool.query(
      'SELECT id, trainee_id, video_url, status FROM competition_lifts WHERE id = $1',
      [liftId]
    );
    if (existingResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Competition lift not found' });
    }

    const lift = existingResult.rows[0];
    if (req.user.role !== 'admin') {
      if (lift.trainee_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: you cannot delete this lift',
        });
      }
      if (lift.status === 'approved') {
        return res.status(403).json({
          success: false,
          message: 'Approved competition lifts can only be removed by an admin',
        });
      }
    }

    await pool.query('DELETE FROM competition_lifts WHERE id = $1', [liftId]);
    removeStoredVideo(lift.video_url);

    return res.json({
      success: true,
      message: 'Competition lift deleted',
      data: { id: liftId },
    });
  } catch (err) {
    console.error('deleteCompetitionLift error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

module.exports = {
  listRankLifts,
  createRankLift,
  deleteRankLift,
  listCompetitionLifts,
  getCompetitionLeaderboard,
  getCompetitionLiftById,
  submitCompetitionLift,
  reviewCompetitionLift,
  deleteCompetitionLift,
};