const mongoose = require("mongoose");
const User = require("../models/User");
const { verifySessionToken } = require("../utils/sessionToken");

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email
  };
}

function getBearerToken(req) {
  const authorizationHeader = req.header("authorization") || "";

  if (authorizationHeader.toLowerCase().startsWith("bearer ")) {
    return authorizationHeader.slice(7).trim();
  }

  if (req.query && req.query.token) {
    return String(req.query.token).trim();
  }

  return "";
}

async function requireAuthenticatedUser(req, res, next) {
  try {
    const token = getBearerToken(req);

    if (!token) {
      return res.status(401).json({
        status: "error",
        message: "Missing session token"
      });
    }

    const payload = verifySessionToken(token);

    if (!payload?.userId || !mongoose.Types.ObjectId.isValid(payload.userId)) {
      return res.status(401).json({
        status: "error",
        message: "Invalid or expired session"
      });
    }

    const user = await User.findById(payload.userId).lean();

    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "User session is no longer valid. Please log in again."
      });
    }

    req.authUser = sanitizeUser(user);
    req.user = sanitizeUser(user);
    return next();
  } catch (error) {
    console.error("Authentication middleware error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to validate the current user"
    });
  }
}

module.exports = requireAuthenticatedUser;
