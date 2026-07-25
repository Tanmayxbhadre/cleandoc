const mongoose = require("mongoose");

const uploadedDocumentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
      default: null,
      index: true
    },
    sectionName: {
      type: String,
      default: "Unsorted"
    },
    originalName: {
      type: String,
      required: true,
      trim: true
    },
    displayName: {
      type: String,
      trim: true,
      default: ""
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
    }
  },
  { timestamps: true }
);

uploadedDocumentSchema.index({ userId: 1, sectionId: 1, createdAt: -1 });

module.exports =
  mongoose.models.UploadedDocument ||
  mongoose.model("UploadedDocument", uploadedDocumentSchema);
