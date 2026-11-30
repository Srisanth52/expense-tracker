
const express = require("express");

const router = express.Router();

const {
  createIncome,
  getIncome,
  updateIncome,
  deleteIncome,
} = require("../controllers/incomeController");

// CREATE
router.post("/", createIncome);

// GET ALL
router.get("/", getIncome);

// UPDATE
router.put("/:id", updateIncome);

// DELETE
router.delete("/:id", deleteIncome);

module.exports = router;
