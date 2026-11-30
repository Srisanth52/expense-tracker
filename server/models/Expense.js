
const mongoose = require("mongoose");

const EXPENSE_CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Education",
  "Health",
  "Entertainment",
  "Others",
];

const PAYMENT_METHODS = [
  "Cash",
  "UPI",
  "Debit Card",
  "Credit Card",
  "Net Banking",
  "Other",
  "Recurring",
];

const expenseSchema = new mongoose.Schema(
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
        values: EXPENSE_CATEGORIES,
        message: "Invalid expense category",
      },
    },

    date: {
      type: Date,
      required: [true, "Date is required"],
      validate: {
        validator: (value) => value instanceof Date && !isNaN(value.getTime()),
        message: "Invalid expense date",
      },
    },

    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [200, "Description cannot exceed 200 characters"],
    },

    paymentMethod: {
      type: String,
      required: [true, "Payment method is required"],
      trim: true,
      enum: {
        values: PAYMENT_METHODS,
        message: "Invalid payment method",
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

// Prevent duplicate generated expenses for the same scheduled occurrence
expenseSchema.index(
  { recurringScheduleId: 1, recurrenceOccurrence: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurringScheduleId: { $type: "objectId" },
      recurrenceOccurrence: { $type: "date" },
    },
  }
);

const Expense = mongoose.model("Expense", expenseSchema);

module.exports = Expense;
