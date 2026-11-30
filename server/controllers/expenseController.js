
const mongoose = require("mongoose");
const Expense = require("../models/Expense");

const CATEGORIES = [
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
];

const MAX_AMOUNT = 1000000000;

const validateExpenseData = (data, isUpdate = false) => {
  const errors = [];

  const requiredFields = [
    "amount",
    "category",
    "date",
    "paymentMethod",
  ];

  if (!isUpdate) {
    for (const field of requiredFields) {
      if (
        data[field] === undefined ||
        data[field] === null ||
        data[field] === ""
      ) {
        errors.push(`${field} is required`);
      }
    }
  }

  if (data.amount !== undefined) {
    if (
      typeof data.amount !== "number" ||
      !Number.isFinite(data.amount) ||
      data.amount <= 0 ||
      data.amount > MAX_AMOUNT
    ) {
      errors.push(
        "Amount must be a positive number not exceeding 1000000000"
      );
    }
  }

  if (data.category !== undefined) {
    if (
      typeof data.category !== "string" ||
      !CATEGORIES.includes(data.category)
    ) {
      errors.push("Invalid expense category");
    }
  }

  if (data.paymentMethod !== undefined) {
    if (
      typeof data.paymentMethod !== "string" ||
      !PAYMENT_METHODS.includes(data.paymentMethod)
    ) {
      errors.push("Invalid payment method");
    }
  }

  if (data.date !== undefined) {
    const date = new Date(data.date);

    if (
      typeof data.date !== "string" &&
      !(data.date instanceof Date)
    ) {
      errors.push("Invalid expense date");
    } else if (isNaN(date.getTime())) {
      errors.push("Invalid expense date");
    }
  }

  if (data.description !== undefined) {
    if (
      typeof data.description !== "string" ||
      data.description.length > 200
    ) {
      errors.push(
        "Description must be a string up to 200 characters"
      );
    }
  }

  return errors;
};

// CREATE EXPENSE
const createExpense = async (req, res, next) => {
  try {
    const data = {
      amount: req.body.amount,
      category: req.body.category,
      date: req.body.date,
      description: req.body.description,
      paymentMethod: req.body.paymentMethod,
    };

    const errors = validateExpenseData(data);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        errors,
      });
    }

    const expense = await Expense.create(data);

    res.status(201).json({
      success: true,
      message: "Expense added successfully",
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL EXPENSES
const getExpenses = async (req, res, next) => {
  try {
    const expenses = await Expense.find().sort({
      date: -1,
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      count: expenses.length,
      data: expenses,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE EXPENSE
const updateExpense = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense ID",
      });
    }

    const allowedFields = [
      "amount",
      "category",
      "date",
      "description",
      "paymentMethod",
    ];

    const data = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        data[field] = req.body[field];
      }
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
    }

    const errors = validateExpenseData(data, true);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        errors,
      });
    }

    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      data,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: "Expense not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Expense updated successfully",
      data: expense,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE EXPENSE
const deleteExpense = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense ID",
      });
    }

    const expense = await Expense.findByIdAndDelete(req.params.id);

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: "Expense not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// EXPENSE SUMMARY
const getExpenseSummary = async (req, res, next) => {
  try {
    const result = await Expense.aggregate([
      {
        $group: {
          _id: null,
          totalExpenses: {
            $sum: "$amount",
          },
          transactionCount: {
            $sum: 1,
          },
          averageExpense: {
            $avg: "$amount",
          },
        },
      },
    ]);

    const categorySummary = await Expense.aggregate([
      {
        $group: {
          _id: "$category",
          total: {
            $sum: "$amount",
          },
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          total: -1,
        },
      },
    ]);

    const summary = result[0] || {
      totalExpenses: 0,
      transactionCount: 0,
      averageExpense: 0,
    };

    res.status(200).json({
      success: true,
      data: {
        totalExpenses: summary.totalExpenses,
        transactionCount: summary.transactionCount,
        averageExpense: summary.averageExpense,
        categorySummary,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createExpense,
  getExpenses,
  updateExpense,
  deleteExpense,
  getExpenseSummary,
};
