
const mongoose = require("mongoose");

const MAX_BUDGET = 1000000000;

const categoryBudgetSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      minlength: [1, "Category cannot be empty"],
      maxlength: [50, "Category cannot exceed 50 characters"],
    },

    limit: {
      type: Number,
      required: [true, "Category budget limit is required"],
      min: [0, "Category budget cannot be negative"],
      max: [MAX_BUDGET, "Category budget exceeds the allowed limit"],
      validate: {
        validator: Number.isFinite,
        message: "Category budget must be a finite number",
      },
    },
  },
  { _id: false }
);

const budgetSchema = new mongoose.Schema(
  {
    month: {
      type: String,
      required: [true, "Budget month is required"],
      validate: {
        validator: (value) =>
          /^\d{4}-(0[1-9]|1[0-2])$/.test(value),
        message: "Month must be in YYYY-MM format with a valid month",
      },
    },

    totalBudget: {
      type: Number,
      required: [true, "Total budget is required"],
      min: [0, "Total budget cannot be negative"],
      max: [MAX_BUDGET, "Total budget exceeds the allowed limit"],
      default: 0,
      validate: {
        validator: Number.isFinite,
        message: "Total budget must be a finite number",
      },
    },

    categoryBudgets: {
      type: [categoryBudgetSchema],
      default: [],
      validate: {
        validator: (value) => Array.isArray(value) && value.length <= 100,
        message: "Cannot have more than 100 category budgets",
      },
    },
  },
  { timestamps: true }
);

// One budget document per month
budgetSchema.index({ month: 1 }, { unique: true });

module.exports = mongoose.model("Budget", budgetSchema);
