const express = require("express");

const router = express.Router();

const {
  createExpense,
  getExpenses,
  updateExpense,
  deleteExpense,
  getExpenseSummary,
} = require("../controllers/expenseController");

// GET SUMMARY
router.get("/summary", getExpenseSummary);

// CREATE
router.post("/", createExpense);

// GET ALL
router.get("/", getExpenses);

// UPDATE
router.put("/:id", updateExpense);

// DELETE
router.delete("/:id", deleteExpense);

module.exports = router;