const express = require('express');
const cors = require('cors');
const pool = require('./config/database');
const authRoutes = require('./routes/auth.routes');
const workoutRoutes = require('./routes/workout.routes');
const liftRoutes = require('./routes/lift.routes');
const aiChatRoutes = require('./routes/aiChat.routes');

const app = express();
app.use(cors());
app.use(express.json());

// Static media from /mnt/storage on the server
app.use('/videos', express.static('/mnt/storage/videos'));
app.use('/gif-db', express.static('/mnt/storage/exercise-gifs-db'));

// Health check
app.get('/api/v1/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS server_time');
    res.json({ success: true, message: 'OK', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Phase 1 routes
app.use('/api/v1/auth', authRoutes);

// Phase 2 routes
app.use('/api/v1/workouts', workoutRoutes);
app.use('/api/v1/lifts', liftRoutes);
app.use('/api/v1/ai-chats', aiChatRoutes);

module.exports = app;