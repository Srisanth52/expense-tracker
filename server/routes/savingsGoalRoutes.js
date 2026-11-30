
const express = require("express");
const router = express.Router();

const {
  createSavingsGoal,
  getSavingsGoals,
  getSavingsGoalById,
  updateSavingsGoal,
  addSavingsAmount,
  deleteSavingsGoal,
} = require("../controllers/savingsGoalController");

// Create a savings goal
router.post("/", createSavingsGoal);

// Get all savings goals
router.get("/", getSavingsGoals);

// Get a single savings goal
router.get("/:id", getSavingsGoalById);

// Update a savings goal
router.put("/:id", updateSavingsGoal);

// Add savings contribution
router.patch("/:id/contribute", addSavingsAmount);

// Delete a savings goal
router.delete("/:id", deleteSavingsGoal);

module.exports = router;
