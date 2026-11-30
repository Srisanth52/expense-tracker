
const mongoose = require("mongoose");

const INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Internship",
  "Business",
  "Investments",
  "Gift",
  "Other",
];

const incomeSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: [0.01, "Amount must be greater than zero"],
      max: [1000000000, "Amount exceeds the allowed limit"],
      validate: {
        validator: Number.isFinite,
        message: "Amount must be a finite number",
      },
    },

    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      enum: {
        values: INCOME_CATEGORIES,
        message: "Invalid income category",
      },
    },

    description: {
      type: String,
      default: "",
      maxlength: [200, "Description cannot exceed 200 characters"],
      trim: true,
    },

    source: {
      type: String,
      default: "",
      maxlength: [100, "Source cannot exceed 100 characters"],
      trim: true,
    },

    date: {
      type: Date,
      required: [true, "Date is required"],
      validate: {
        validator: (value) => value instanceof Date && !isNaN(value.getTime()),
        message: "Invalid income date",
      },
    },

    recurringScheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecurringTransaction",
      default: null,
    },

    recurrenceOccurrence: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate generated income for the same scheduled occurrence
incomeSchema.index(
  { recurringScheduleId: 1, recurrenceOccurrence: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurringScheduleId: { $type: "objectId" },
      recurrenceOccurrence: { $type: "date" },
    },
  }
);

module.exports = mongoose.model("Income", incomeSchema);
