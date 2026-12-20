const User = require("../models/User");
const Session = require("../models/Session");
const Request = require("../models/Request");
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");
const { awardXp } = require("../services/rewardService");

const isValidUrl = (value) => {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
};

const parseAvailabilityDays = (value) => {
  if (!value || value === "Not provided") return [];

  if (/monday\s*[-–—]\s*friday/i.test(value)) {
    return ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  }

  return value
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);
};

const parseAvailabilityTime = (value) => {
  if (!value || value === "Not provided") {
    return { start: "17:00", end: "20:00" };
  }

  const convertTo24Hour = (time) => {
    const trimmed = time.trim();

    if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;

    const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);

    if (!match) return null;

    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const period = match[3].toUpperCase();

    if (hour < 1 || hour > 12 || minute > 59) return null;

    if (period === "PM" && hour !== 12) hour += 12;
    if (period === "AM" && hour === 12) hour = 0;

    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };

  const parts = value.split(/\s*[-–—]\s*/);

  if (parts.length !== 2) return null;

  const start = convertTo24Hour(parts[0]);
  const end = convertTo24Hour(parts[1]);

  if (!start || !end || start >= end) return null;

  return { start, end };
};


// Create a session from an accepted request
const createSession = async (req, res) => {
  try {
    const {
      requestId,
      direction = "requested",
      scheduledAt,
      duration = 60,
      meetingLink = "",
    } = req.body;

    if (!requestId || !scheduledAt) {
      return res.status(400).json({
        message: "Request ID and scheduled date are required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    if (!["requested", "offered"].includes(direction)) {
      return res.status(400).json({
        message: "Invalid session direction.",
      });
    }

    // Validate and normalize meeting link
    const normalizedMeetingLink =
      typeof meetingLink === "string" ? meetingLink.trim() : null;

    if (
      normalizedMeetingLink === null ||
      !isValidUrl(normalizedMeetingLink)
    ) {
      return res.status(400).json({
        message: "Please provide a valid meeting link.",
      });
    }

    const date = new Date(scheduledAt);

    if (Number.isNaN(date.getTime()) || date <= new Date()) {
      return res.status(400).json({
        message: "Please provide a valid future date and time.",
      });
    }

    const sessionDuration = Number(duration);

    if (
      !Number.isInteger(sessionDuration) ||
      sessionDuration < 15 ||
      sessionDuration > 240
    ) {
      return res.status(400).json({
        message: "Session duration must be between 15 and 240 minutes.",
      });
    }

    const request = await Request.findById(requestId);

    if (!request) {
      return res.status(404).json({
        message: "Request not found.",
      });
    }

    if (request.status !== "accepted") {
      return res.status(400).json({
        message: "A session can only be created from an accepted request.",
      });
    }

    const userId = req.user._id.toString();

    const isParticipant =
      request.sender.toString() === userId ||
      request.receiver.toString() === userId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You are not part of this request.",
      });
    }

    // Support older requests that do not have the new fields
    const exchangeMode = request.exchangeMode || "teacher-learner";
    const requestedSkill = request.requestedSkill || request.skill;

    let teacher;
    let student;
    let skill;

    if (direction === "requested") {
      // Receiver teaches the requested skill to sender
      teacher = request.receiver;
      student = request.sender;
      skill = requestedSkill;
    } else {
      // Only mutual exchanges can have the offered direction
      if (exchangeMode !== "mutual") {
        return res.status(400).json({
          message:
            "Teacher–Learner requests support only one session direction.",
        });
      }

      if (!request.offeredSkill) {
        return res.status(400).json({
          message: "The offered teaching skill is missing from this request.",
        });
      }

      // Sender teaches the offered skill to receiver
      teacher = request.sender;
      student = request.receiver;
      skill = request.offeredSkill;
    }

// Check the selected teacher's availability
const teacherProfile = await User.findById(teacher).select(
  "availabilityDays availabilityTime isTeachingOpen"
);

if (!teacherProfile) {
  return res.status(404).json({
    message: "Teacher profile not found.",
  });
}

if (teacherProfile.isTeachingOpen === false) {
  return res.status(400).json({
    message: "This teacher is currently unavailable for teaching.",
  });
}

const availableDays = parseAvailabilityDays(
  teacherProfile.availabilityDays
);

const availableTime = parseAvailabilityTime(
  teacherProfile.availabilityTime
);

if (!availableDays.length || !availableTime) {
  return res.status(400).json({
    message: "The teacher's availability is not configured correctly.",
  });
}

// Use the teacher's local date and time (SkillOra currently uses India time)
const teacherDate = new Date(
  date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
);

const selectedDay = teacherDate.toLocaleDateString("en-US", {
  weekday: "long",
});

const selectedTime = `${String(teacherDate.getHours()).padStart(2, "0")}:${String(
  teacherDate.getMinutes()
).padStart(2, "0")}`;

if (!availableDays.includes(selectedDay)) {
  return res.status(400).json({
    message: `The teacher is not available on ${selectedDay}. Available days: ${availableDays.join(", ")}.`,
  });
}

if (
  selectedTime < availableTime.start ||
  selectedTime >= availableTime.end
) {
  return res.status(400).json({
    message: `The teacher is available only between ${availableTime.start} and ${availableTime.end}.`,
  });
}
const [startHour, startMinute] = selectedTime.split(":").map(Number);

const [endHour, endMinute] = availableTime.end
  .split(":")
  .map(Number);

const sessionStartMinutes = startHour * 60 + startMinute;
const availabilityEndMinutes = endHour * 60 + endMinute;

if (
  sessionStartMinutes + sessionDuration > availabilityEndMinutes
) {
  return res.status(400).json({
    message: "The selected session duration exceeds the teacher's available hours.",
  });
}


    // Prevent duplicate sessions for the same direction
    const existingSession = await Session.findOne({
      request: requestId,
      direction,
    });

    if (existingSession) {
      return res.status(409).json({
        message:
          "A session already exists for this direction of the request.",
      });
    }

    const session = await Session.create({
  request: requestId,
  teacher,
  student,
  skill,
  direction,
  scheduledAt: date,
  duration: sessionDuration,
  meetingLink: normalizedMeetingLink,
  roomName: `skillora-${randomUUID()}`,
});

    res.status(201).json({
      message: "Session created successfully.",
      session,
    });
  } catch (error) {
    console.error("Create session error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        message:
          "A session already exists for this direction of the request.",
      });
    }

    res.status(500).json({
      message: error.message,
    });
  }
};

// Get all sessions involving logged-in user
const getMySessions = async (req, res) => {
  try {
    const sessions = await Session.find({
      $or: [
        { teacher: req.user._id },
        { student: req.user._id },
      ],
    })
      .populate("teacher", "name email profession profileImage")
      .populate("student", "name email profession profileImage")
      .populate("request", "exchangeMode requestedSkill offeredSkill status")
      .sort({ scheduledAt: 1 });

    res.status(200).json({
      message: "Sessions fetched successfully.",
      count: sessions.length,
      sessions,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Get one session by ID
const getSessionById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid session ID.",
      });
    }

    const session = await Session.findById(req.params.id)
      .populate("teacher", "name email profession profileImage")
      .populate("student", "name email profession profileImage")
      .populate("request", "exchangeMode requestedSkill offeredSkill status");

    if (!session) {
      return res.status(404).json({
        message: "Session not found.",
      });
    }

    const isParticipant =
      session.teacher._id.toString() === req.user._id.toString() ||
      session.student._id.toString() === req.user._id.toString();

    if (!isParticipant) {
      return res.status(403).json({
        message: "You cannot access this session.",
      });
    }

    res.status(200).json({
      message: "Session fetched successfully.",
      session,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Update session status
const updateSessionStatus = async (req, res) => {
  try {
    const { status } = req.body;

    // Validate session ID
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        message: "Invalid session ID.",
      });
    }

    if (!["completed", "cancelled"].includes(status)) {
      return res.status(400).json({
        message: "Status must be completed or cancelled.",
      });
    }

    const session = await Session.findOne({
      _id: req.params.id,
      $or: [
        { teacher: req.user._id },
        { student: req.user._id },
      ],
    });

    if (!session) {
      return res.status(404).json({
        message: "Session not found.",
      });
    }

    if (session.status !== "upcoming") {
      return res.status(400).json({
        message: "This session has already been handled.",
      });
    }

    session.status = status;
    await session.save();

    if (status === "completed") {
      await Promise.all([
        awardXp({ userId: session.teacher, points: 60, reason: "Completed a teaching session", sourceKey: `session-completed:${session._id}:teacher`, metadata: { sessionId: session._id, skill: session.skill } }),
        awardXp({ userId: session.student, points: 50, reason: "Completed a learning session", sourceKey: `session-completed:${session._id}:student`, metadata: { sessionId: session._id, skill: session.skill } }),
      ]);
    }

    res.status(200).json({
      message: `Session ${status} successfully.`,
      session,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Check whether teacher or learner can join the Jitsi room
const getSessionJoinAccess = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate session ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid session ID.",
      });
    }

    // Find session
    const session = await Session.findById(id);

    if (!session) {
      return res.status(404).json({
        message: "Session not found.",
      });
    }

    // Only teacher and learner can join
    const userId = req.user._id.toString();

    const isParticipant =
      session.teacher.toString() === userId ||
      session.student.toString() === userId;

    if (!isParticipant) {
      return res.status(403).json({
        message: "You are not authorized to join this session.",
      });
    }

    // Prevent joining cancelled or completed sessions
    if (session.status !== "upcoming") {
      return res.status(403).json({
        message: "This session is no longer available.",
        canJoin: false,
      });
    }

    // Calculate joining window
    const startTime = new Date(session.scheduledAt).getTime();
    const duration = session.duration || 60;

    if (!Number.isFinite(startTime)) {
      return res.status(400).json({
        message: "Invalid session date.",
      });
    }

    const endTime = startTime + duration * 60 * 1000;
    const now = Date.now();

    // Allow joining 10 minutes before and after
    const joinOpensAt = startTime - 10 * 60 * 1000;
    const joinClosesAt = endTime + 10 * 60 * 1000;

    const canJoin =
      now >= joinOpensAt &&
      now <= joinClosesAt;

    return res.status(200).json({
      message: canJoin
        ? "You can join the learning room."
        : now < joinOpensAt
          ? "The learning room is not open yet."
          : "The learning session joining window has ended.",

      canJoin,
      joinOpensAt,
      joinClosesAt,
      scheduledAt: session.scheduledAt,
      duration: session.duration,

      // Only provide meeting details when joining is allowed
      ...(canJoin && {
        roomName: session.roomName,
        meetingLink: session.meetingLink,
      }),
    });

  } catch (error) {
    console.error("Session join access error:", error);

    return res.status(500).json({
      message: "Unable to check session joining access.",
    });
  }
};


module.exports = {
  createSession,
  getMySessions,
  getSessionById,
  updateSessionStatus,
  getSessionJoinAccess,
};
