const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { register, login, getMe, updateMe } = require('../controllers/auth.controller');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', requireAuth, getMe);
router.patch('/me', requireAuth, updateMe);

module.exports = router;