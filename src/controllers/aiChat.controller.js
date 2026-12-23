const pool = require('../config/database');

const CHAT_COLUMNS = 'id, user_id, is_user_message, message_content, created_at';
const MAX_MESSAGE_LENGTH = 10000;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function parsePositiveInt(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

async function listMessages(req, res) {
  try {
    let limit = DEFAULT_LIMIT;
    if (req.query.limit !== undefined) {
      const parsed = parsePositiveInt(req.query.limit);
      if (!parsed || parsed > MAX_LIMIT) {
        return res.status(400).json({
          success: false,
          message: `limit must be an integer between 1 and ${MAX_LIMIT}`,
        });
      }
      limit = parsed;
    }

    // Grab the newest N messages, then return them oldest-to-newest for chat display
    const result = await pool.query(
      `SELECT ${CHAT_COLUMNS}
       FROM (
         SELECT ${CHAT_COLUMNS}
         FROM ai_chat_logs
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2
       ) recent
       ORDER BY recent.created_at ASC, recent.id ASC`,
      [req.user.id, limit]
    );

    return res.json({
      success: true,
      message: 'OK',
      data: result.rows,
    });
  } catch (err) {
    console.error('listMessages error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function createMessage(req, res) {
  try {
    const body = req.body || {};
    const messageContent =
      typeof body.message_content === 'string' ? body.message_content.trim() : '';

    if (!messageContent || messageContent.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `message_content is required and must be ${MAX_MESSAGE_LENGTH} characters or fewer`,
      });
    }

    let isUserMessage = true;
    if (body.is_user_message !== undefined) {
      if (typeof body.is_user_message !== 'boolean') {
        return res.status(400).json({
          success: false,
          message: 'is_user_message must be a boolean',
        });
      }
      isUserMessage = body.is_user_message;
    }

    const result = await pool.query(
      `INSERT INTO ai_chat_logs (user_id, is_user_message, message_content)
       VALUES ($1, $2, $3)
       RETURNING ${CHAT_COLUMNS}`,
      [req.user.id, isUserMessage, messageContent]
    );

    return res.status(201).json({
      success: true,
      message: 'Message saved',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('createMessage error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function deleteMessage(req, res) {
  try {
    const messageId = parsePositiveInt(req.params.id);
    if (!messageId) {
      return res.status(400).json({ success: false, message: 'Invalid message ID' });
    }

    const result = await pool.query(
      'DELETE FROM ai_chat_logs WHERE id = $1 AND user_id = $2 RETURNING id',
      [messageId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    return res.json({
      success: true,
      message: 'Message deleted',
      data: { id: messageId },
    });
  } catch (err) {
    console.error('deleteMessage error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

async function clearMessages(req, res) {
  try {
    const result = await pool.query(
      'DELETE FROM ai_chat_logs WHERE user_id = $1',
      [req.user.id]
    );

    return res.json({
      success: true,
      message: 'Chat history cleared',
      data: { deleted_count: result.rowCount },
    });
  } catch (err) {
    console.error('clearMessages error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

module.exports = {
  listMessages,
  createMessage,
  deleteMessage,
  clearMessages,
};