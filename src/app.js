const express = require("express");
const cors = require("cors");
const pool = require("./config/database");

const app = express();
app.use(cors());
app.use(express.json());

// Serve videos and the 1,323-exercise GIF library from /mnt/storage on the server
app.use("/videos", express.static("/mnt/storage/videos"));
app.use("/gif-db", express.static("/mnt/storage/exercise-gifs-db"));

// Verify Express <-> PostgreSQL connection
app.get("/api/v1/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS server_time");
    res.json({ success: true, message: "OK", data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = app;
