
const mongoose = require("mongoose");

const MAX_AMOUNT = 1000000000;

const recurringTransactionSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: ["expense", "income"],
            required: [true, "Transaction type is required"],
        },

        amount: {
            type: Number,
            required: [true, "Amount is required"],
            min: [0.01, "Amount must be greater than zero"],
            max: [MAX_AMOUNT, "Amount exceeds the allowed limit"],
            validate: {
                validator: Number.isFinite,
                message: "Amount must be a finite number",
            },
        },

        category: {
            type: String,
            required: [true, "Category is required"],
            trim: true,
            minlength: [1, "Category cannot be empty"],
            maxlength: [50, "Category cannot exceed 50 characters"],
        },

        description: {
            type: String,
            trim: true,
            maxlength: [200, "Description cannot exceed 200 characters"],
            default: "",
        },

        frequency: {
            type: String,
            enum: ["daily", "weekly", "monthly", "yearly"],
            required: [true, "Frequency is required"],
        },

        startDate: {
            type: Date,
            required: [true, "Start date is required"],
            validate: {
                validator: (value) => value instanceof Date && !isNaN(value.getTime()),
                message: "Invalid start date",
            },
        },

        endDate: {
            type: Date,
            default: null,
            validate: {
                validator: (value) =>
                    value === null || (value instanceof Date && !isNaN(value.getTime())),
                message: "Invalid end date",
            },
        },

        nextDueDate: {
            type: Date,
            required: [true, "Next due date is required"],
            validate: {
                validator: (value) => value instanceof Date && !isNaN(value.getTime()),
                message: "Invalid next due date",
            },
        },

        lastGeneratedDate: {
            type: Date,
            default: null,
            validate: {
                validator: (value) =>
                    value === null || (value instanceof Date && !isNaN(value.getTime())),
                message: "Invalid last generated date",
            },
            processingLockUntil: {
                type: Date,
                default: null,
            },

            processingLockToken: {
                type: String,
                default: null,
            },
        },

        status: {
            type: String,
            enum: ["active", "paused", "cancelled", "completed"],
            default: "active",
        },
    },
    {
        timestamps: true,
    }
);

// Validate end date
recurringTransactionSchema.pre("validate", function () {
    if (this.endDate && this.startDate && this.endDate < this.startDate) {
        this.invalidate("endDate", "End date cannot be before start date");
    }
});

module.exports = mongoose.model(
    "RecurringTransaction",
    recurringTransactionSchema
);
