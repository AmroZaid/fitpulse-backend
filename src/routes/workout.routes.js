const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  listWorkouts,
  getWorkoutById,
  createWorkout,
  updateWorkout,
  deleteWorkout,
} = require('../controllers/workout.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/', listWorkouts);
router.get('/:id', getWorkoutById);
router.post('/', createWorkout);
router.patch('/:id', updateWorkout);
router.delete('/:id', deleteWorkout);

module.exports = router;