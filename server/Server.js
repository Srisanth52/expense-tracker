
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
require("dotenv").config();

const {
  processDueRecurringTransactions,
} = require("./services/recurringTransactionProcessor");

const connectDB = require("./config/db");
const expenseRoutes = require("./routes/expenses");
const budgetRoutes = require("./routes/budgetRoutes");
const incomeRoutes = require("./routes/incomeRoutes");
const errorHandler = require("./middleware/errorHandler");
const savingsGoalRoutes = require("./routes/savingsGoalRoutes");
const recurringTransactionRoutes = require("./routes/recurringTransactionRoutes");

const app = express();

// Security headers
app.use(helmet());

// CORS
app.use(
  cors({
    origin: "http://localhost:5173",
  })
);

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 300, // Maximum 300 requests per window per IP
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

// JSON parser
app.use(express.json({ limit: "10kb" }));

// Health check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ExpenseFlow API is running",
  });
});

// Apply rate limiting to API requests
app.use("/api", apiLimiter);

// Expense API
app.use("/api/expenses", expenseRoutes);

// Budget API
app.use("/api/budgets", budgetRoutes);

// Income API
app.use("/api/income", incomeRoutes);

// Savings Goal API
app.use("/api/savings-goals", savingsGoalRoutes);

// Recurring Transactions API
app.use("/api/recurring-transactions", recurringTransactionRoutes);

// Unknown route
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

// Error handler
app.use(errorHandler);

// Start server after database connection
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });

  // Prevent overlapping scheduler executions
  let schedulerRunning = false;

  const runScheduler = async () => {
    if (schedulerRunning) return;

    schedulerRunning = true;

    try {
      await processDueRecurringTransactions();
    } catch (error) {
      console.error("Recurring transaction scheduler error:", error);
    } finally {
      schedulerRunning = false;
    }
  };

  // Process due transactions immediately after startup
  runScheduler();

  // Check for due recurring transactions every minute
  setInterval(runScheduler, 60 * 1000);
};

startServer().catch((error) => {
  console.error("Server startup error:", error);
  process.exit(1);
});
