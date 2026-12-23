const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/database");

const SAFE_USER_COLUMNS =
  "id, name, email, role, current_weight, height, coach_id, subscription_end_date, created_at";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

function parseOptionalPositiveNumber(value, fieldName) {
  if (value === undefined) return { provided: false, value: null };
  if (value === null) return { provided: true, value: null };
  if (typeof value === "boolean" || value === "") {
    return { error: `${fieldName} must be a positive number` };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return { error: `${fieldName} must be a positive number` };
  }
  return { provided: true, value: num };
}

async function register(req, res) {
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name is required and must be 100 characters or fewer",
      });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 150) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required",
      });
    }
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
      });
    }

    const weightCheck = parseOptionalPositiveNumber(
      body.current_weight,
      "current_weight",
    );
    if (weightCheck.error) {
      return res
        .status(400)
        .json({ success: false, message: weightCheck.error });
    }
    const heightCheck = parseOptionalPositiveNumber(body.height, "height");
    if (heightCheck.error) {
      return res
        .status(400)
        .json({ success: false, message: heightCheck.error });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, current_weight, height)
       VALUES ($1, $2, $3, 'trainee', $4, $5)
       RETURNING ${SAFE_USER_COLUMNS}`,
      [name, email, passwordHash, weightCheck.value, heightCheck.value],
    );

    const user = result.rows[0];
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: "Account created",
      data: { user, token },
    });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }
    console.error("Register error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

async function login(req, res) {
  try {
    const body = req.body || {};
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const result = await pool.query(
      `SELECT ${SAFE_USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
      [email],
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const userRow = result.rows[0];
    const isMatch = await bcrypt.compare(password, userRow.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const { password_hash, ...user } = userRow;
    const token = signToken(user);

    return res.json({
      success: true,
      message: "Login successful",
      data: { user, token },
    });
  } catch (err) {
    console.error("Login error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

async function getMe(req, res) {
  try {
    const result = await pool.query(
      `SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = $1`,
      [req.user.id],
    );
    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    return res.json({
      success: true,
      message: "OK",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("getMe error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

async function updateMe(req, res) {
  try {
    const body = req.body || {};
    const updates = [];
    const values = [];

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 100) {
        return res.status(400).json({
          success: false,
          message: "Name must be a non-empty string up to 100 characters",
        });
      }
      values.push(name);
      updates.push(`name = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "current_weight")) {
      const weightCheck = parseOptionalPositiveNumber(
        body.current_weight,
        "current_weight",
      );
      if (weightCheck.error) {
        return res
          .status(400)
          .json({ success: false, message: weightCheck.error });
      }
      values.push(weightCheck.value);
      updates.push(`current_weight = $${values.length}`);
    }

    if (Object.prototype.hasOwnProperty.call(body, "height")) {
      const heightCheck = parseOptionalPositiveNumber(body.height, "height");
      if (heightCheck.error) {
        return res
          .status(400)
          .json({ success: false, message: heightCheck.error });
      }
      values.push(heightCheck.value);
      updates.push(`height = $${values.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message:
          "Provide at least one field to update (name, current_weight, height)",
      });
    }

    values.push(req.user.id);
    const result = await pool.query(
      `UPDATE users
       SET ${updates.join(", ")}
       WHERE id = $${values.length}
       RETURNING ${SAFE_USER_COLUMNS}`,
      values,
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    return res.json({
      success: true,
      message: "Profile updated",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("updateMe error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

module.exports = { register, login, getMe, updateMe };
