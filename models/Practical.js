const mongoose = require("mongoose");

const vivaNoteSchema = new mongoose.Schema({
  question: { type: String, required: true },
  answer: { type: String, required: true },
  important: { type: Boolean, default: false }
});

const outputMediaSchema = new mongoose.Schema({
  url: { type: String, required: true },
  caption: { type: String, default: "" },
  order: { type: Number, default: 0 }
});

const versionSnapshotSchema = new mongoose.Schema({
  versionNumber: { type: Number, required: true },
  snapshot: { type: Object, required: true },
  createdAt: { type: Date, default: Date.now }
});

const practicalSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    number: {
      type: Number,
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    aim: {
      type: String,
      default: ""
    },
    theory: {
      type: String,
      default: ""
    },
    algorithm: {
      type: String,
      default: ""
    },
    code: {
      type: String,
      default: ""
    },
    codeLanguage: {
      type: String,
      default: "cpp"
    },
    conclusion: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: ["Not Started", "Draft", "Performed", "Checked", "Signed", "Submitted", "Missing"],
      default: "Draft"
    },
    performed: { type: Boolean, default: false },
    checked: { type: Boolean, default: false },
    signed: { type: Boolean, default: false },
    submitted: { type: Boolean, default: false },
    dueDate: { type: Date },
    vivaNotes: [vivaNoteSchema],
    outputImages: [outputMediaSchema],
    versions: [versionSnapshotSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model("Practical", practicalSchema);
