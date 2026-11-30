
const express = require("express");
const router = express.Router();

const {
  createRecurringTransaction,
  getRecurringTransactions,
  getRecurringTransactionById,
  updateRecurringTransaction,
  pauseRecurringTransaction,
  resumeRecurringTransaction,
  cancelRecurringTransaction,
  deleteRecurringTransaction,
} = require("../controllers/recurringTransactionController");

// Create recurring transaction
router.post("/", createRecurringTransaction);

// Get all recurring transactions
router.get("/", getRecurringTransactions);

// Get recurring transaction by ID
router.get("/:id", getRecurringTransactionById);

// Update recurring transaction
router.put("/:id", updateRecurringTransaction);

// Pause recurring transaction
router.patch("/:id/pause", pauseRecurringTransaction);

// Resume recurring transaction
router.patch("/:id/resume", resumeRecurringTransaction);

// Cancel recurring transaction
router.patch("/:id/cancel", cancelRecurringTransaction);

// Delete recurring transaction
router.delete("/:id", deleteRecurringTransaction);

module.exports = router;
