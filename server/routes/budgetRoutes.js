
const express = require("express");
const router = express.Router();

const {
  getBudget,
  saveBudget,
  getBudgetProgress,
} = require("../controllers/budgetController");

// GET BUDGET PROGRESS
router.get("/progress", getBudgetProgress);

// GET BUDGET
router.get("/", getBudget);

// SAVE BUDGET
router.post("/", saveBudget);

module.exports = router;
