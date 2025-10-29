// server.js
import express from "express";
import http from "http";
import { Server as IOServer } from "socket.io";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "secret";
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/chatappDB";

const app = express();
const server = http.createServer(app);
const io = new IOServer(server);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// MongoDB / Mongoose
await mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});
console.log("✅ Connected to MongoDB");

// User schema
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }, // hashed
});
const User = mongoose.model("User", userSchema);

// Gemini setup (wrap in try so server still works if key missing)
let genModel = null;
try {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  genModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
  console.log("✅ Gemini model configured (gemini-2.5-flash)");
} catch (e) {
  console.warn("⚠️ Gemini not configured (check GEMINI_API_KEY). AI calls will fallback.", e?.message || e);
}

// ========== Auth routes ==========

// Register
app.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "username and password required" });

    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: "username already exists" });

    const hashed = await bcrypt.hash(password, 10);
    const user = new User({ username, password: hashed });
    await user.save();

    return res.status(201).json({ message: "registered" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "server error" });
  }
});

// Login -> returns JWT + username
app.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: "username and password required" });

    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ error: "invalid credentials" });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: "invalid credentials" });

    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: "8h" });
    return res.json({ token, username: user.username });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "server error" });
  }
});

// ========== In-memory shared chat history ==========
let chatHistory = []; // { sender: string, text: string, ts: number }

// helper limit history length
function pushMessage(sender, text) {
  chatHistory.push({ sender, text, ts: Date.now() });
  if (chatHistory.length > 500) chatHistory = chatHistory.slice(-500); // keep last 500 messages
}

// ========== Socket.IO auth & handlers ==========
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) {
    return next(new Error("Unauthorized: token required"));
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = { id: decoded.id, username: decoded.username };
    next();
  } catch (err) {
    next(new Error("Unauthorized: invalid token"));
  }
});

io.on("connection", (socket) => {
  console.log("🟢 A user connected:", socket.id);

  // Send existing history
  socket.emit("chatHistory", chatHistory);

  socket.on("chatMessage", async ({ username, text }) => {
    if (!username || !text) return;

    // Save user message to history
    chatHistory.push({ sender: username, text });
    io.emit("chatMessage", { sender: username, text });

    // Check if message is directed at Gemini
    if (text.toLowerCase().startsWith("@gemini")) {
      const prompt = text.replace(/^@gemini/i, "").trim();

      try {
        // Convert history into Gemini chat format
        const contextMessages = chatHistory.slice(-20).map(m => ({
          role: m.sender === "AI" ? "model" : "user",
          parts: [{ text: `${m.sender}: ${m.text}` }]
        }));

        // Start a Gemini chat session with context
        const chat = genModel.startChat({ history: contextMessages });

        const result = await chat.sendMessage(prompt);
        const aiReply = result.response.text();

        // Save and broadcast Gemini reply
        chatHistory.push({ sender: "AI", text: aiReply });
        io.emit("chatMessage", { sender: "AI", text: aiReply });
      } catch (err) {
        console.error("❌ Gemini error:", err);
        io.emit("chatMessage", { sender: "AI", text: "⚠️ Gemini service unavailable." });
      }
    }
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});
