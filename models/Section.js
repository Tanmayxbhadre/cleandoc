const mongoose = require("mongoose");

const sectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    aliases: {
      type: [String],
      default: []
    }
  },
  { timestamps: true }
);

sectionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.Section || mongoose.model("Section", sectionSchema);
