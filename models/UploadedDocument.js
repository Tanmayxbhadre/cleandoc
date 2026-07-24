const mongoose = require("mongoose");

const uploadedDocumentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    originalName: {
      type: String,
      required: true,
      trim: true
    },
    storedName: {
      type: String,
      required: true,
      trim: true
    },
    storagePath: {
      type: String,
      required: true,
      select: false
    },
    subjectKey: {
      type: String,
      default: "unsorted",
      index: true
    },
    subjectName: {
      type: String,
      default: "Unsorted"
    },
    subjectCode: {
      type: String,
      default: ""
    },
    practicalNumber: {
      type: Number,
      default: null
    },
    fileType: {
      type: String,
      enum: ["document", "pdf", "image", "code", "archive", "other"],
      default: "other"
    },
    mimeType: {
      type: String,
      default: ""
    },
    fileSize: {
      type: Number,
      default: 0
    },
    confidence: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

uploadedDocumentSchema.index({ userId: 1, subjectKey: 1, practicalNumber: 1, createdAt: -1 });

module.exports = mongoose.models.UploadedDocument || mongoose.model("UploadedDocument", uploadedDocumentSchema);
