const pool = require('../config/database');

const WORKOUT_COLUMNS =
  'id, creator_id, trainee_id, title, exercises_json, is_completed, created_at';

function parsePositiveInt(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function validateExercisesArray(exercises) {
  if (!Array.isArray(exercises)) {
    return 'exercises_json must be a JSON array of exercise objects';
  }
  const allObjects = exercises.every(
    (item) => item !== null && typeof item === 'object' && !Array.isArray(item)
  );
  if (!allObjects) {
    return 'Each entry in exercises_json must be a JSON object';
  }
  return null;
}

function canAccessWorkout(user, workoutRow) {
  if (user.role === 'admin') return true;
  if (workoutRow.trainee_id === user.id) return true;
  if (workoutRow.creator_id === user.id) return true;
  if (user.role === 'coach' && workoutRow.trainee_coach_id === user.id) return true;
  return false;
}

async function listWorkouts(req, res) {
  try {
    const conditions = [];
    const values = [];

    if (req.user.role === 'trainee') {
      values.push(req.user.id);
      conditions.push(`w.trainee_id = $${values.length}`);
    } else if (req.user.role === 'coach') {
      values.push(req.user.id);
      conditions.push(
        `(w.trainee_id = $${values.length} OR w.creator_id = $${values.length} OR u.coach_id = $${values.length})`
      );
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
      conditions.push(`w.trainee_id = $${values.length}`);
    }

    if (req.query.completed !== undefined) {
      if (req.query.completed !== 'true' && req.query.completed !== 'false') {
        return res.status(400).json({
          success: false,
          message: 'completed query parameter must be true or false',
        });
      }
      values.push(req.query.completed === 'true');
      conditions.push(`w.is_completed = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT w.id, w.creator_id, w.trainee_id, w.title, w.exercises_json, w.is_completed, w.created_at
       FROM workouts w
       JOIN users u ON u.id = w.trainee_id
       ${whereClause}
       ORDER BY w.created_at DESC, w.id DESC`,
      values
    );

    return res.json({
      success: true,
      message: 'OK',
      data: result.rows,
    });
  } catch (err) {
    console.error('listWorkouts error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function getWorkoutById(req, res) {
  try {
    const workoutId = parsePositiveInt(req.params.id);
    if (!workoutId) {
      return res.status(400).json({ success: false, message: 'Invalid workout ID' });
    }

    const result = await pool.query(
      `SELECT w.id, w.creator_id, w.trainee_id, w.title, w.exercises_json, w.is_completed, w.created_at,
              u.coach_id AS trainee_coach_id
       FROM workouts w
       JOIN users u ON u.id = w.trainee_id
       WHERE w.id = $1`,
      [workoutId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Workout not found' });
    }

    const row = result.rows[0];
    if (!canAccessWorkout(req.user, row)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you do not have access to this workout',
      });
    }

    const { trainee_coach_id, ...workout } = row;
    return res.json({
      success: true,
      message: 'OK',
      data: workout,
    });
  } catch (err) {
    console.error('getWorkoutById error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function createWorkout(req, res) {
  try {
    const body = req.body || {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';

    if (!title || title.length > 150) {
      return res.status(400).json({
        success: false,
        message: 'title is required and must be 150 characters or fewer',
      });
    }

    const exercisesError = validateExercisesArray(body.exercises_json);
    if (exercisesError) {
      return res.status(400).json({ success: false, message: exercisesError });
    }

    let isCompleted = false;
    if (body.is_completed !== undefined) {
      if (typeof body.is_completed !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'is_completed must be a boolean',
        });
      }
      isCompleted = body.is_completed;
    }

    let traineeId = req.user.id;
    if (body.trainee_id !== undefined) {
      traineeId = parsePositiveInt(body.trainee_id);
      if (!traineeId) {
        return res.status(400).json({
          success: false,
          message: 'trainee_id must be a positive integer',
        });
      }
    }

    if (req.user.role === 'trainee' && traineeId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: trainees can only create workouts for themselves',
      });
    }

    if (traineeId !== req.user.id) {
      const traineeResult = await pool.query(
        'SELECT id, coach_id FROM users WHERE id = $1',
        [traineeId]
      );
      if (traineeResult.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Trainee not found' });
      }
      if (req.user.role === 'coach' && traineeResult.rows[0].coach_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: you can only create workouts for your assigned trainees',
        });
      }
    }

    const result = await pool.query(
      `INSERT INTO workouts (creator_id, trainee_id, title, exercises_json, is_completed)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING ${WORKOUT_COLUMNS}`,
      [req.user.id, traineeId, title, JSON.stringify(body.exercises_json), isCompleted]
    );

    return res.status(201).json({
      success: true,
      message: 'Workout created',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('createWorkout error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function updateWorkout(req, res) {
  try {
    const workoutId = parsePositiveInt(req.params.id);
    if (!workoutId) {
      return res.status(400).json({ success: false, message: 'Invalid workout ID' });
    }

    const existingResult = await pool.query(
      `SELECT w.id, w.creator_id, w.trainee_id, u.coach_id AS trainee_coach_id
       FROM workouts w
       JOIN users u ON u.id = w.trainee_id
       WHERE w.id = $1`,
      [workoutId]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Workout not found' });
    }
    if (!canAccessWorkout(req.user, existingResult.rows[0])) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you cannot update this workout',
      });
    }

    const body = req.body || {};
    const updates = [];
    const values = [];

    if (Object.prototype.hasOwnProperty.call(body, 'title')) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'title must be a non-empty string up to 150 characters',
        });
      }
      values.push(title);
      updates.push(`title = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'exercises_json')) {
      const exercisesError = validateExercisesArray(body.exercises_json);
      if (exercisesError) {
        return res.status(400).json({ success: false, message: exercisesError });
      }
      values.push(JSON.stringify(body.exercises_json));
      updates.push(`exercises_json = $${values.length}::jsonb`);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'is_completed')) {
      if (typeof body.is_completed !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'is_completed must be a boolean',
        });
      }
      values.push(body.is_completed);
      updates.push(`is_completed = $${values.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Provide at least one field to update (title, exercises_json, is_completed)',
      });
    }

    values.push(workoutId);
    const result = await pool.query(
      `UPDATE workouts
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       RETURNING ${WORKOUT_COLUMNS}`,
      values
    );

    return res.json({
      success: true,
      message: 'Workout updated',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('updateWorkout error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function deleteWorkout(req, res) {
  try {
    const workoutId = parsePositiveInt(req.params.id);
    if (!workoutId) {
      return res.status(400).json({ success: false, message: 'Invalid workout ID' });
    }

    const existingResult = await pool.query(
      `SELECT w.id, w.creator_id, w.trainee_id, u.coach_id AS trainee_coach_id
       FROM workouts w
       JOIN users u ON u.id = w.trainee_id
       WHERE w.id = $1`,
      [workoutId]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Workout not found' });
    }
    if (!canAccessWorkout(req.user, existingResult.rows[0])) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you cannot delete this workout',
      });
    }

    await pool.query('DELETE FROM workouts WHERE id = $1', [workoutId]);

    return res.json({
      success: true,
      message: 'Workout deleted',
      data: { id: workoutId },
    });
  } catch (err) {
    console.error('deleteWorkout error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

module.exports = {
  listWorkouts,
  getWorkoutById,
  createWorkout,
  updateWorkout,
  deleteWorkout,
};