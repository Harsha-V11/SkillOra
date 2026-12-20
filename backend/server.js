
const express = require("express");
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const Request = require("./models/Request");
const Conversation = require("./models/Conversation");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const skillRoutes = require("./routes/skillRoutes");
const discoverRoutes = require("./routes/discoverRoutes");
const requestRoutes = require("./routes/requestRoutes");
const chatRoutes = require("./routes/chatRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const messagingRoutes = require("./routes/messagingRoutes");
const roadmapRoutes = require("./routes/roadmapRoutes");
const assessmentRoutes = require("./routes/assessmentRoutes");
const rewardRoutes = require("./routes/rewardRoutes");
const communityRoutes = require("./routes/communityRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const { protect } = require("./middleware/authMiddleware");
const mongooseIdValid = (value) => /^[a-fA-F0-9]{24}$/.test(String(value || ""));

const app = express();
const server = http.createServer(app);
// CORS configuration
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:5174",
  ...(process.env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
];

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  },
});
app.set("io", io);

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Authentication required"));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded.id) return next(new Error("Invalid token"));
    socket.userId = decoded.id;
    next();
  } catch { next(new Error("Invalid or expired token")); }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.userId}`);
  socket.on("chat:join", async (requestId, acknowledge = () => {}) => {
    try {
      const request = await Request.findById(requestId).select("sender receiver status");
      if (!request || request.status !== "accepted") return acknowledge({ ok: false, message: "Accepted conversation not found." });
      const userId = String(socket.userId);
      if (String(request.sender) !== userId && String(request.receiver) !== userId) return acknowledge({ ok: false, message: "Not a conversation participant." });
      socket.join(`conversation:${requestId}`);
      acknowledge({ ok: true });
    } catch { acknowledge({ ok: false, message: "Unable to join conversation." }); }
  });
  socket.on("messaging:join", async (conversationId, acknowledge = () => {}) => {
    try {
      if (!mongooseIdValid(conversationId)) return acknowledge({ ok: false, message: "Invalid conversation ID." });
      const conversation = await Conversation.findOne({ _id: conversationId, participants: { $elemMatch: { user: socket.userId, leftAt: null } } }).select("_id");
      if (!conversation) return acknowledge({ ok: false, message: "Conversation not found or access denied." });
      socket.join(`conversation:${conversationId}`);
      acknowledge({ ok: true });
    } catch { acknowledge({ ok: false, message: "Unable to join conversation." }); }
  });
  socket.on("messaging:typing", async (payload = {}) => {
    try {
      const { conversationId, isTyping } = payload;
      if (!mongooseIdValid(conversationId) || typeof isTyping !== "boolean") return;
      const conversation = await Conversation.findOne({ _id: conversationId, participants: { $elemMatch: { user: socket.userId, leftAt: null } } }).select("_id");
      if (!conversation) return;
      socket.to(`conversation:${conversationId}`).emit("messaging:typing", { conversationId, userId: socket.userId, isTyping });
    } catch { /* Ignore transient typing signal failures. */ }
  });
});

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an origin (such as Postman)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.error("CORS blocked origin:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "20kb" }));

// Public test route
app.get("/", (req, res) => {
  res.send("SkillOra Backend is running!");
});

// Authentication routes
app.use("/api/auth", authRoutes);

// Application routes
app.use("/api/users", userRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/discover", discoverRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/messaging", messagingRoutes);
app.use("/api/community", communityRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/roadmaps", roadmapRoutes);
app.use("/api/assessments", assessmentRoutes);
app.use("/api/rewards", rewardRoutes);

// Protected test route
app.get("/api/protected", protect, (req, res) => {
  res.status(200).json({
    message: "You have successfully accessed a protected route!",
    user: req.user,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    message: "Route not found.",
  });
});

// Error handler
app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      message: "Invalid JSON request body.",
    });
  }

  res.status(500).json({
    message: "Internal server error.",
  });
});

// Start server after MongoDB connects
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`SkillOra server running on port ${PORT}`);
      console.log("Allowed frontend origins:", allowedOrigins);
    });
  })
  .catch((error) => {
    console.error("Failed to start SkillOra server:", error.message);
    process.exit(1);
  });
