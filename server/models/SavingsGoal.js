
const mongoose = require("mongoose");

const MAX_AMOUNT = 1000000000;

const savingsGoalSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Goal name is required"],
      trim: true,
      minlength: [1, "Goal name cannot be empty"],
      maxlength: [100, "Goal name cannot exceed 100 characters"],
    },

    targetAmount: {
      type: Number,
      required: [true, "Target amount is required"],
      min: [1, "Target amount must be greater than zero"],
      max: [MAX_AMOUNT, "Target amount exceeds the allowed limit"],
      validate: {
        validator: Number.isFinite,
        message: "Target amount must be a finite number",
      },
    },

    currentAmount: {
      type: Number,
      default: 0,
      min: [0, "Current amount cannot be negative"],
      max: [MAX_AMOUNT, "Current amount exceeds the allowed limit"],
      validate: {
        validator: Number.isFinite,
        message: "Current amount must be a finite number",
      },
    },

    deadline: {
      type: Date,
      required: [true, "Deadline is required"],
      validate: {
        validator: (value) => value instanceof Date && !isNaN(value.getTime()),
        message: "Invalid goal deadline",
      },
    },

    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: [50, "Category cannot exceed 50 characters"],
    },

    description: {
      type: String,
      trim: true,
      maxlength: [300, "Description cannot exceed 300 characters"],
      default: "",
    },

    status: {
      type: String,
      enum: ["active", "completed"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

// Automatically mark the goal completed when the target is reached.
savingsGoalSchema.pre("save", function () {
  if (this.currentAmount >= this.targetAmount) {
    this.status = "completed";
  } else {
    this.status = "active";
  }
});

module.exports = mongoose.model("SavingsGoal", savingsGoalSchema);
