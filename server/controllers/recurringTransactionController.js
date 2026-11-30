
const mongoose = require("mongoose");
const RecurringTransaction = require("../models/RecurringTransaction");

const MAX_AMOUNT = 1000000000;
const MAX_CATEGORY_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 200;

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

const isValidAmount = (value) => {
  if (
    value === null ||
    value === undefined ||
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return false;
  }

  const amount = Number(value);

  return (
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= MAX_AMOUNT
  );
};

const isValidDate = (value) =>
  (typeof value === "string" || value instanceof Date) &&
  !Number.isNaN(new Date(value).getTime());

const isValidType = (type) =>
  ["expense", "income"].includes(type);

const isValidFrequency = (frequency) =>
  ["daily", "weekly", "monthly", "yearly"].includes(frequency);

const isValidCategory = (category) =>
  typeof category === "string" &&
  category.trim().length > 0 &&
  category.trim().length <= MAX_CATEGORY_LENGTH;

const isValidDescription = (description) =>
  typeof description === "string" &&
  description.length <= MAX_DESCRIPTION_LENGTH;

const isValidRequestBody = (body) =>
  body &&
  typeof body === "object" &&
  !Array.isArray(body);

// Create recurring transaction
const createRecurringTransaction = async (req, res, next) => {
  try {
    if (!isValidRequestBody(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
    }

    const {
      type,
      amount,
      category,
      description,
      frequency,
      startDate,
      endDate,
    } = req.body;

    if (
      type === undefined ||
      amount === undefined ||
      category === undefined ||
      frequency === undefined ||
      startDate === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    if (!isValidType(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction type",
      });
    }

    if (!isValidFrequency(frequency)) {
      return res.status(400).json({
        success: false,
        message: "Invalid frequency",
      });
    }

    if (!isValidAmount(amount)) {
      return res.status(400).json({
        success: false,
        message: "Amount must be greater than zero and at most 1000000000",
      });
    }

    if (!isValidCategory(category)) {
      return res.status(400).json({
        success: false,
        message: "Category must be between 1 and 50 characters",
      });
    }

    const normalizedDescription =
      description === undefined ? "" : description;

    if (!isValidDescription(normalizedDescription)) {
      return res.status(400).json({
        success: false,
        message: "Description cannot exceed 200 characters",
      });
    }

    if (!isValidDate(startDate)) {
      return res.status(400).json({
        success: false,
        message: "Invalid start date",
      });
    }

    const parsedStartDate = new Date(startDate);

    let parsedEndDate = null;

    if (endDate !== undefined && endDate !== null && endDate !== "") {
      if (!isValidDate(endDate)) {
        return res.status(400).json({
          success: false,
          message: "Invalid end date",
        });
      }

      parsedEndDate = new Date(endDate);

      if (parsedEndDate < parsedStartDate) {
        return res.status(400).json({
          success: false,
          message: "End date cannot be before start date",
        });
      }
    }

    const recurringTransaction = await RecurringTransaction.create({
      type,
      amount: Number(amount),
      category: category.trim(),
      description: normalizedDescription.trim(),
      frequency,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
      nextDueDate: parsedStartDate,
      status: "active",
    });

    return res.status(201).json({
      success: true,
      message: "Recurring transaction created successfully",
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Get all recurring transactions
const getRecurringTransactions = async (req, res, next) => {
  try {
    const recurringTransactions = await RecurringTransaction.find().sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: recurringTransactions.length,
      data: recurringTransactions,
    });
  } catch (error) {
    next(error);
  }
};

// Get recurring transaction by ID
const getRecurringTransactionById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Update recurring transaction
const updateRecurringTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    if (!isValidRequestBody(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body",
      });
    }

    const allowedFields = [
      "type",
      "amount",
      "category",
      "description",
      "frequency",
      "startDate",
      "endDate",
    ];

    const suppliedFields = Object.keys(req.body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or empty update request",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    if (
      ["cancelled", "completed"].includes(recurringTransaction.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Cannot edit a cancelled or completed schedule",
      });
    }

    const {
      type,
      amount,
      category,
      description,
      frequency,
      startDate,
      endDate,
    } = req.body;

    // Validate and apply type
    if (type !== undefined) {
      if (!isValidType(type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction type",
        });
      }

      recurringTransaction.type = type;
    }

    // Validate and apply amount
    if (amount !== undefined) {
      if (!isValidAmount(amount)) {
        return res.status(400).json({
          success: false,
          message: "Amount must be greater than zero and at most 1000000000",
        });
      }

      recurringTransaction.amount = Number(amount);
    }

    // Validate and apply category
    if (category !== undefined) {
      if (!isValidCategory(category)) {
        return res.status(400).json({
          success: false,
          message: "Category must be between 1 and 50 characters",
        });
      }

      recurringTransaction.category = category.trim();
    }

    // Validate and apply description
    if (description !== undefined) {
      if (!isValidDescription(description)) {
        return res.status(400).json({
          success: false,
          message: "Description cannot exceed 200 characters",
        });
      }

      recurringTransaction.description = description.trim();
    }

    // Validate and apply frequency
    if (frequency !== undefined) {
      if (!isValidFrequency(frequency)) {
        return res.status(400).json({
          success: false,
          message: "Invalid frequency",
        });
      }

      recurringTransaction.frequency = frequency;
    }

    // Validate and apply start date
    if (startDate !== undefined) {
      if (!isValidDate(startDate)) {
        return res.status(400).json({
          success: false,
          message: "Invalid start date",
        });
      }

      recurringTransaction.startDate = new Date(startDate);
    }

    // Validate and apply end date
    if (endDate !== undefined) {
      if (endDate === null || endDate === "") {
        recurringTransaction.endDate = null;
      } else {
        if (!isValidDate(endDate)) {
          return res.status(400).json({
            success: false,
            message: "Invalid end date",
          });
        }

        recurringTransaction.endDate = new Date(endDate);
      }
    }

    if (
      recurringTransaction.endDate &&
      recurringTransaction.endDate < recurringTransaction.startDate
    ) {
      return res.status(400).json({
        success: false,
        message: "End date cannot be before start date",
      });
    }

    // Reset schedule only when the start date is explicitly changed
    if (startDate !== undefined) {
      recurringTransaction.nextDueDate = recurringTransaction.startDate;
      recurringTransaction.lastGeneratedDate = null;
    }

    await recurringTransaction.save();

    return res.status(200).json({
      success: true,
      message: "Recurring transaction updated successfully",
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Pause recurring transaction
const pauseRecurringTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    if (recurringTransaction.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "Only active schedules can be paused",
      });
    }

    recurringTransaction.status = "paused";
    await recurringTransaction.save();

    return res.status(200).json({
      success: true,
      message: "Recurring transaction paused",
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Resume recurring transaction
const resumeRecurringTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    if (recurringTransaction.status !== "paused") {
      return res.status(400).json({
        success: false,
        message: "Only paused schedules can be resumed",
      });
    }

    recurringTransaction.status = "active";
    await recurringTransaction.save();

    return res.status(200).json({
      success: true,
      message: "Recurring transaction resumed",
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Cancel recurring transaction
const cancelRecurringTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    if (["cancelled", "completed"].includes(recurringTransaction.status)) {
      return res.status(400).json({
        success: false,
        message: "Schedule is already cancelled or completed",
      });
    }

    recurringTransaction.status = "cancelled";
    await recurringTransaction.save();

    return res.status(200).json({
      success: true,
      message: "Recurring transaction cancelled",
      data: recurringTransaction,
    });
  } catch (error) {
    next(error);
  }
};

// Delete recurring transaction
const deleteRecurringTransaction = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recurring transaction ID",
      });
    }

    const recurringTransaction = await RecurringTransaction.findById(id);

    if (!recurringTransaction) {
      return res.status(404).json({
        success: false,
        message: "Recurring transaction not found",
      });
    }

    await recurringTransaction.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Recurring transaction deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRecurringTransaction,
  getRecurringTransactions,
  getRecurringTransactionById,
  updateRecurringTransaction,
  pauseRecurringTransaction,
  resumeRecurringTransaction,
  cancelRecurringTransaction,
  deleteRecurringTransaction,
};
