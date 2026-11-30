
const mongoose = require("mongoose");
const SavingsGoal = require("../models/SavingsGoal");

const MAX_AMOUNT = 1000000000;
const MAX_NAME_LENGTH = 100;
const MAX_CATEGORY_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 500;

const isValidAmount = (value, allowZero = true) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  (allowZero ? value >= 0 : value > 0) &&
  value <= MAX_AMOUNT;

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

const isValidDate = (value) => {
  if (!(typeof value === "string" || value instanceof Date)) {
    return false;
  }

  const parsed = new Date(value);

  return !Number.isNaN(parsed.getTime());
};

const isValidText = (value, maxLength, allowEmpty = false) =>
  typeof value === "string" &&
  (allowEmpty || value.trim().length > 0) &&
  value.length <= maxLength;

// CREATE SAVINGS GOAL
const createSavingsGoal = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid savings goal request",
      });
    }

    const {
      name,
      targetAmount,
      currentAmount,
      deadline,
      category,
      description,
    } = req.body;

    if (
      name === undefined ||
      targetAmount === undefined ||
      deadline === undefined
    ) {
      return res.status(400).json({
        message: "Name, target amount and deadline are required",
      });
    }

    if (!isValidText(name, MAX_NAME_LENGTH)) {
      return res.status(400).json({
        message: "Name must be between 1 and 100 characters",
      });
    }

    if (!isValidAmount(targetAmount, false)) {
      return res.status(400).json({
        message: "Target amount must be greater than zero and at most 1000000000",
      });
    }

    const current = currentAmount === undefined ? 0 : currentAmount;

    if (!isValidAmount(current)) {
      return res.status(400).json({
        message: "Current amount must be between zero and 1000000000",
      });
    }

    if (current > targetAmount) {
      return res.status(400).json({
        message: "Current amount cannot exceed the target amount",
      });
    }

    if (!isValidDate(deadline)) {
      return res.status(400).json({
        message: "Please provide a valid deadline",
      });
    }

    const normalizedCategory = category === undefined ? "General" : category;
    const normalizedDescription =
      description === undefined ? "" : description;

    if (!isValidText(normalizedCategory, MAX_CATEGORY_LENGTH)) {
      return res.status(400).json({
        message: "Category must be between 1 and 50 characters",
      });
    }

    if (
      !isValidText(normalizedDescription, MAX_DESCRIPTION_LENGTH, true)
    ) {
      return res.status(400).json({
        message: "Description cannot exceed 500 characters",
      });
    }

    const goal = new SavingsGoal({
      name: name.trim(),
      targetAmount,
      currentAmount: current,
      deadline: new Date(deadline),
      category: normalizedCategory.trim(),
      description: normalizedDescription.trim(),
    });

    await goal.save();

    return res.status(201).json({
      message: "Savings goal created successfully",
      goal,
    });
  } catch (error) {
    console.error("Create savings goal error:", error.message);

    return res.status(500).json({
      message: "Failed to create savings goal",
    });
  }
};

// GET ALL SAVINGS GOALS
const getSavingsGoals = async (req, res) => {
  try {
    const goals = await SavingsGoal.find().sort({ createdAt: -1 });

    return res.status(200).json(goals);
  } catch (error) {
    console.error("Fetch savings goals error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch savings goals",
    });
  }
};

// GET SINGLE SAVINGS GOAL
const getSavingsGoalById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID",
      });
    }

    const goal = await SavingsGoal.findById(id);

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found",
      });
    }

    return res.status(200).json(goal);
  } catch (error) {
    console.error("Fetch savings goal error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch savings goal",
    });
  }
};

// UPDATE SAVINGS GOAL
const updateSavingsGoal = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID",
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid savings goal request",
      });
    }

    const allowedFields = [
      "name",
      "targetAmount",
      "currentAmount",
      "deadline",
      "category",
      "description",
    ];

    const suppliedFields = Object.keys(req.body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        message: "Invalid or empty update request",
      });
    }

    const goal = await SavingsGoal.findById(id);

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found",
      });
    }

    const { name, targetAmount, currentAmount, deadline, category, description } =
      req.body;

    if (name !== undefined) {
      if (!isValidText(name, MAX_NAME_LENGTH)) {
        return res.status(400).json({
          message: "Name must be between 1 and 100 characters",
        });
      }

      goal.name = name.trim();
    }

    if (targetAmount !== undefined) {
      if (!isValidAmount(targetAmount, false)) {
        return res.status(400).json({
          message: "Target amount must be greater than zero and at most 1000000000",
        });
      }

      goal.targetAmount = targetAmount;
    }

    if (currentAmount !== undefined) {
      if (!isValidAmount(currentAmount)) {
        return res.status(400).json({
          message: "Current amount must be between zero and 1000000000",
        });
      }

      goal.currentAmount = currentAmount;
    }

    if (goal.currentAmount > goal.targetAmount) {
      return res.status(400).json({
        message: "Current amount cannot exceed the target amount",
      });
    }

    if (deadline !== undefined) {
      if (!isValidDate(deadline)) {
        return res.status(400).json({
          message: "Please provide a valid deadline",
        });
      }

      goal.deadline = new Date(deadline);
    }

    if (category !== undefined) {
      if (!isValidText(category, MAX_CATEGORY_LENGTH)) {
        return res.status(400).json({
          message: "Category must be between 1 and 50 characters",
        });
      }

      goal.category = category.trim();
    }

    if (description !== undefined) {
      if (!isValidText(description, MAX_DESCRIPTION_LENGTH, true)) {
        return res.status(400).json({
          message: "Description cannot exceed 500 characters",
        });
      }

      goal.description = description.trim();
    }

    await goal.save();

    return res.status(200).json({
      message: "Savings goal updated successfully",
      goal,
    });
  } catch (error) {
    console.error("Update savings goal error:", error.message);

    return res.status(500).json({
      message: "Failed to update savings goal",
    });
  }
};

// ADD MONEY TO SAVINGS GOAL
const addSavingsAmount = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID",
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid contribution request",
      });
    }

    const { amount } = req.body;

    if (!isValidAmount(amount, false)) {
      return res.status(400).json({
        message: "Contribution amount must be greater than zero and at most 1000000000",
      });
    }

    const goal = await SavingsGoal.findById(id);

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found",
      });
    }

    if (goal.status === "completed") {
      return res.status(400).json({
        message: "This savings goal is already completed",
      });
    }

    if (goal.currentAmount + amount > goal.targetAmount) {
      return res.status(400).json({
        message: "Contribution exceeds the remaining amount",
        remainingAmount: goal.targetAmount - goal.currentAmount,
      });
    }

    goal.currentAmount += amount;

    await goal.save();

    return res.status(200).json({
      message: "Savings contribution added successfully",
      goal,
    });
  } catch (error) {
    console.error("Add savings contribution error:", error.message);

    return res.status(500).json({
      message: "Failed to add savings contribution",
    });
  }
};

// DELETE SAVINGS GOAL
const deleteSavingsGoal = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid savings goal ID",
      });
    }

    const goal = await SavingsGoal.findById(id);

    if (!goal) {
      return res.status(404).json({
        message: "Savings goal not found",
      });
    }

    await SavingsGoal.findByIdAndDelete(id);

    return res.status(200).json({
      message: "Savings goal deleted successfully",
    });
  } catch (error) {
    console.error("Delete savings goal error:", error.message);

    return res.status(500).json({
      message: "Failed to delete savings goal",
    });
  }
};

module.exports = {
  createSavingsGoal,
  getSavingsGoals,
  getSavingsGoalById,
  updateSavingsGoal,
  addSavingsAmount,
  deleteSavingsGoal,
};
