const mongoose = require("mongoose");

const noteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    content: {
      type: String,
      default: "",
      trim: true
    },
    file: {
      type: String,
      default: ""
    },
    fileUrl: {
      type: String,
      default: ""
    },
    fileName: {
      type: String,
      default: ""
    },
    fileType: {
      type: String,
      enum: ["", "pdf", "doc", "image"],
      default: ""
    },
    isFavorite: {
      type: Boolean,
      default: false
    },
    storagePath: {
      type: String,
      default: "",
      select: false
    },
    fileSize: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

noteSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.Note || mongoose.model("Note", noteSchema);
