
const Budget = require("../models/Budget");
const Expense = require("../models/Expense");

const MAX_AMOUNT = 1000000000;
const MAX_CATEGORY_LENGTH = 50;

// Validate YYYY-MM and ensure month is between 01 and 12
const isValidMonth = (month) =>
  typeof month === "string" &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

// Safely validate numeric values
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
    amount >= 0 &&
    amount <= MAX_AMOUNT
  );
};

// GET budget for a month
const getBudget = async (req, res) => {
  try {
    const month = req.query.month;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        message: "Valid month is required (YYYY-MM)",
      });
    }

    const budget = await Budget.findOne({ month });

    if (!budget) {
      return res.status(200).json({
        month,
        totalBudget: 0,
        categoryBudgets: [],
      });
    }

    return res.status(200).json(budget);
  } catch (error) {
    console.error("Get budget error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch budget",
    });
  }
};

// CREATE or UPDATE budget for a month
const saveBudget = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        message: "Invalid budget request",
      });
    }

    const { month, totalBudget, categoryBudgets } = req.body;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        message: "Valid month is required (YYYY-MM)",
      });
    }

    if (!isValidAmount(totalBudget)) {
      return res.status(400).json({
        message: "Total budget must be between 0 and 1000000000",
      });
    }

    if (!Array.isArray(categoryBudgets)) {
      return res.status(400).json({
        message: "Category budgets must be an array",
      });
    }

    if (categoryBudgets.length > 100) {
      return res.status(400).json({
        message: "Maximum 100 category budgets are allowed",
      });
    }

    // Validate and normalize category budgets
    const normalizedCategoryBudgets = [];

    for (const item of categoryBudgets) {
      if (
        !item ||
        typeof item !== "object" ||
        Array.isArray(item) ||
        typeof item.category !== "string"
      ) {
        return res.status(400).json({
          message: "Invalid category budget data",
        });
      }

      const category = item.category.trim();

      if (
        !category ||
        category.length > MAX_CATEGORY_LENGTH ||
        !isValidAmount(item.limit)
      ) {
        return res.status(400).json({
          message: "Invalid category budget data",
        });
      }

      normalizedCategoryBudgets.push({
        category,
        limit: Number(item.limit),
      });
    }

    // Prevent duplicate categories within the same month
    const categoryNames = normalizedCategoryBudgets.map(
      (item) => item.category.toLowerCase()
    );

    if (new Set(categoryNames).size !== categoryNames.length) {
      return res.status(400).json({
        message: "Duplicate categories are not allowed",
      });
    }

    const budget = await Budget.findOneAndUpdate(
      { month },
      {
        month,
        totalBudget: Number(totalBudget),
        categoryBudgets: normalizedCategoryBudgets,
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      message: "Budget saved successfully",
      budget,
    });
  } catch (error) {
    console.error("Save budget error:", error.message);

    return res.status(500).json({
      message: "Failed to save budget",
    });
  }
};

// GET budget progress for a month
const getBudgetProgress = async (req, res) => {
  try {
    const month = req.query.month;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        message: "Valid month is required (YYYY-MM)",
      });
    }

    const budget = await Budget.findOne({ month });

    const totalBudget = budget?.totalBudget || 0;
    const categoryBudgets = budget?.categoryBudgets || [];

    // Calculate month boundaries
    const [year, monthNumber] = month.split("-").map(Number);

    const startDate = new Date(year, monthNumber - 1, 1);
    const endDate = new Date(year, monthNumber, 1);

    // Fetch expenses for the selected month
    const expenses = await Expense.find({
      date: {
        $gte: startDate,
        $lt: endDate,
      },
    });

    const totalSpent = expenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const remaining = totalBudget - totalSpent;

    const percentage =
      totalBudget > 0
        ? (totalSpent / totalBudget) * 100
        : totalSpent > 0
          ? 100
          : 0;

    // Group spending by category
    const spendingByCategory = {};

    expenses.forEach((expense) => {
      const category = expense.category || "Uncategorized";

      spendingByCategory[category] =
        (spendingByCategory[category] || 0) +
        Number(expense.amount || 0);
    });

    const categoryProgress = categoryBudgets.map((item) => {
      const spent = spendingByCategory[item.category] || 0;
      const remainingAmount = item.limit - spent;

      const categoryPercentage =
        item.limit > 0
          ? (spent / item.limit) * 100
          : spent > 0
            ? 100
            : 0;

      return {
        category: item.category,
        limit: item.limit,
        spent,
        remaining: remainingAmount,
        percentage: categoryPercentage,
        exceeded: spent > item.limit,
      };
    });

    return res.status(200).json({
      month,
      totalBudget,
      totalSpent,
      remaining,
      percentage,
      exceeded: totalSpent > totalBudget,
      categoryProgress,
      spendingByCategory,
    });
  } catch (error) {
    console.error("Budget progress error:", error.message);

    return res.status(500).json({
      message: "Failed to calculate budget progress",
    });
  }
};

module.exports = {
  getBudget,
  saveBudget,
  getBudgetProgress,
};
