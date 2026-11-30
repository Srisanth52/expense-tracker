
const mongoose = require("mongoose");
const Income = require("../models/Income");

const CATEGORIES = [
  "Salary",
  "Freelance",
  "Internship",
  "Business",
  "Investments",
  "Gift",
  "Other",
];

const MAX_AMOUNT = 1000000000;

const validateIncomeData = (data, isUpdate = false) => {
  const errors = [];

  const requiredFields = ["amount", "category", "date"];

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
      errors.push("Invalid income category");
    }
  }

  if (data.date !== undefined) {
    const date = new Date(data.date);

    if (
      typeof data.date !== "string" &&
      !(data.date instanceof Date)
    ) {
      errors.push("Invalid income date");
    } else if (isNaN(date.getTime())) {
      errors.push("Invalid income date");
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

  if (data.source !== undefined) {
    if (
      typeof data.source !== "string" ||
      data.source.length > 100
    ) {
      errors.push("Source must be a string up to 100 characters");
    }
  }

  return errors;
};

// CREATE INCOME
const createIncome = async (req, res, next) => {
  try {
    const data = {
      amount: req.body.amount,
      category: req.body.category,
      date: req.body.date,
      description: req.body.description,
      source: req.body.source,
    };

    const errors = validateIncomeData(data);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        errors,
      });
    }

    const income = await Income.create(data);

    res.status(201).json({
      success: true,
      message: "Income added successfully",
      data: income,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL INCOME
const getIncome = async (req, res, next) => {
  try {
    const incomes = await Income.find().sort({
      date: -1,
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      count: incomes.length,
      data: incomes,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE INCOME
const updateIncome = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid income ID",
      });
    }

    const allowedFields = [
      "amount",
      "category",
      "date",
      "description",
      "source",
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

    const errors = validateIncomeData(data, true);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        errors,
      });
    }

    const income = await Income.findByIdAndUpdate(
      req.params.id,
      data,
      {
        new: true,
        runValidators: true,
      }
    );

    if (!income) {
      return res.status(404).json({
        success: false,
        message: "Income not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Income updated successfully",
      data: income,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE INCOME
const deleteIncome = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid income ID",
      });
    }

    const income = await Income.findByIdAndDelete(req.params.id);

    if (!income) {
      return res.status(404).json({
        success: false,
        message: "Income not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Income deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createIncome,
  getIncome,
  updateIncome,
  deleteIncome,
};
