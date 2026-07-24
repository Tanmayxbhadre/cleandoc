const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Semester"
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    totalPracticals: {
      type: Number,
      default: 10
    },
    colorCode: {
      type: String,
      default: "#4f46e5"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subject", subjectSchema);
