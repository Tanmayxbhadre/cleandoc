const mongoose = require("mongoose");

const templateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    },
    collegeName: {
      type: String,
      default: "Government Engineering College"
    },
    department: {
      type: String,
      default: "Department of Computer Engineering"
    },
    academicYear: {
      type: String,
      default: "2025 - 2026"
    },
    logoUrl: {
      type: String,
      default: ""
    },
    fontFamily: {
      type: String,
      default: "Calibri"
    },
    primaryColor: {
      type: String,
      default: "#1e3a8a"
    },
    signatureFields: {
      type: [String],
      default: ["Faculty Signature", "Head of Department", "External Examiner"]
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Template", templateSchema);
