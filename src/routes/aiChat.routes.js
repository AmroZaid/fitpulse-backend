const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  listMessages,
  createMessage,
  deleteMessage,
  clearMessages,
} = require('../controllers/aiChat.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/', listMessages);
router.post('/', createMessage);
router.delete('/', clearMessages);
router.delete('/:id', deleteMessage);

module.exports = router;