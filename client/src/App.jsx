import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  ReceiptText,
  Wallet,
  TrendingUp,
  Plus,
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  Pencil,
  X,
  LoaderCircle,
  Menu,
  Target,
  Repeat,
  FileText,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";

import {
  getExpenses,
  getExpenseSummary,
  createExpense,
  updateExpense,
  deleteExpense,
} from "./services/expenseService";

import AnalyticsCharts from "./components/AnalyticsCharts";
import BudgetPage from "./components/BudgetPage";
import IncomePage from "./components/IncomePage";
import FinancialOverview from "./components/FinancialOverview";
import SavingsGoalsPage from "./components/SavingsGoalsPage";
import RecurringTransactionsPage from "./components/RecurringTransactionsPage";
import ReportsPage from "./components/ReportsPage";

const MAX_AMOUNT = 1_000_000_000;
const MAX_DESCRIPTION_LENGTH = 200;
const REQUEST_TIMEOUT = 10000;

const COLORS = [
  "#6366F1",
  "#14B8A6",
  "#F59E0B",
  "#F43F5E",
  "#8B5CF6",
  "#0EA5E9",
  "#84CC16",
  "#64748B",
];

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

const DEFAULT_SUMMARY = {
  totalExpenses: 0,
  transactionCount: 0,
  averageExpense: 0,
  categorySummary: [],
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const formatDate = (date) => {
  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "Invalid date";

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const dateKey = (date) => {
  const d = new Date(date);

  if (Number.isNaN(d.getTime())) return "";

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
};

const today = () => dateKey(new Date());

const isValidDateInput = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const validateId = (id) => /^[a-fA-F0-9]{24}$/.test(String(id || ""));

const validateExpense = (form) => {
  const errors = [];

  const amount = Number(form.amount);

  if (!form.amount || !Number.isFinite(amount) || amount <= 0) {
    errors.push("Amount must be greater than zero.");
  } else if (amount > MAX_AMOUNT) {
    errors.push("Amount exceeds the maximum allowed value.");
  }

  if (!CATEGORIES.includes(form.category)) {
    errors.push("Select a valid expense category.");
  }

  if (!PAYMENT_METHODS.includes(form.paymentMethod)) {
    errors.push("Select a valid payment method.");
  }

  if (!isValidDateInput(form.date)) {
    errors.push("Enter a valid expense date.");
  }

  if (String(form.description || "").length > MAX_DESCRIPTION_LENGTH) {
    errors.push("Description cannot exceed 200 characters.");
  }

  return errors;
};

const emptyForm = {
  amount: "",
  category: "Food",
  date: today(),
  description: "",
  paymentMethod: "UPI",
};

function App() {
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);

  const [activePage, setActivePage] = useState("Dashboard");

  const [monthlyBudget, setMonthlyBudget] = useState(null);
  const [budgetLoading, setBudgetLoading] = useState(true);
  const [budgetError, setBudgetError] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Prevent duplicate requests triggered before React updates state.
  const saveLock = useRef(false);
  const deleteLock = useRef(false);
  const dashboardLock = useRef(false);

  // Dashboard API loading
  const loadDashboard = useCallback(async () => {
    if (dashboardLock.current) return;

    dashboardLock.current = true;
    setLoading(true);
    setError("");

    try {
      const [expenseResponse, summaryResponse] = await Promise.all([
        getExpenses(),
        getExpenseSummary(),
      ]);

      if (!Array.isArray(expenseResponse?.data)) {
        throw new Error("Invalid expense data received from the server.");
      }

      setExpenses(expenseResponse.data);

      setSummary(summaryResponse?.data || DEFAULT_SUMMARY);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to connect to the ExpenseFlow server."
      );
    } finally {
      setLoading(false);
      dashboardLock.current = false;
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Monthly budget loading with timeout and cleanup
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const fetchMonthlyBudget = async () => {
      setBudgetLoading(true);
      setBudgetError("");

      const now = new Date();
      const month = `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, "0")}`;

      let timeoutId;

      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            controller.abort();
            reject(new Error("Budget request timed out."));
          }, REQUEST_TIMEOUT);
        });

        const fetchPromise = fetch(
          `http://localhost:5000/api/budgets?month=${encodeURIComponent(
            month
          )}`,
          { signal: controller.signal }
        );

        const response = await Promise.race([fetchPromise, timeoutPromise]);

        if (!response.ok) {
          throw new Error("Unable to load monthly budget.");
        }

        const data = await response.json();

        if (mounted) {
          setMonthlyBudget(data);
        }
      } catch (err) {
        if (mounted && err.name !== "AbortError") {
          setBudgetError(err.message || "Unable to load budget.");
          setMonthlyBudget(null);
        }
      } finally {
        clearTimeout(timeoutId);

        if (mounted) {
          setBudgetLoading(false);
        }
      }
    };

    fetchMonthlyBudget();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  // Current date and month
  const now = new Date();

  const currentMonth = `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;

  const todayKey = dateKey(now);

  // Expense filtering
  const filteredExpenses = useMemo(() => {
    const term = search.toLowerCase().trim();

    return expenses.filter((expense) => {
      const expenseDate = dateKey(expense.date);

      if (!expenseDate) return false;

      let dateMatches = true;

      if (dateRange === "today") {
        dateMatches = expenseDate === todayKey;
      } else if (dateRange === "week") {
        const startOfWeek = new Date(now);
        startOfWeek.setHours(0, 0, 0, 0);

        const day = startOfWeek.getDay();

        startOfWeek.setDate(
          startOfWeek.getDate() - (day === 0 ? 6 : day - 1)
        );

        dateMatches =
          expenseDate >= dateKey(startOfWeek) &&
          expenseDate <= todayKey;
      } else if (dateRange === "month") {
        dateMatches = expenseDate.slice(0, 7) === currentMonth;
      } else if (dateRange === "custom") {
        dateMatches =
          (!customStartDate || expenseDate >= customStartDate) &&
          (!customEndDate || expenseDate <= customEndDate);
      }

      const categoryMatches =
        categoryFilter === "all" ||
        expense.category === categoryFilter;

      const searchMatches =
        !term ||
        (expense.category || "").toLowerCase().includes(term) ||
        (expense.description || "").toLowerCase().includes(term) ||
        (expense.paymentMethod || "").toLowerCase().includes(term);

      return dateMatches && categoryMatches && searchMatches;
    });
  }, [
    expenses,
    search,
    dateRange,
    categoryFilter,
    customStartDate,
    customEndDate,
    todayKey,
    currentMonth,
  ]);

  // Current-month expenses
  const currentMonthExpenses = useMemo(
    () =>
      expenses.filter(
        (expense) => dateKey(expense.date).slice(0, 7) === currentMonth
      ),
    [expenses, currentMonth]
  );

  const monthlySpent = currentMonthExpenses.reduce(
    (total, expense) => total + Number(expense.amount || 0),
    0
  );

  const monthlyBudgetAmount = Number(
    monthlyBudget?.totalBudget ??
      (monthlyBudget?.categoryBudgets || []).reduce(
        (total, item) => total + Number(item.limit || 0),
        0
      )
  );

  const budgetRemaining = monthlyBudgetAmount - monthlySpent;

  const budgetPercentage =
    monthlyBudgetAmount > 0
      ? (monthlySpent / monthlyBudgetAmount) * 100
      : 0;

  const budgetExceeded =
    monthlyBudgetAmount > 0 && budgetPercentage >= 100;

  const budgetWarning =
    monthlyBudgetAmount > 0 &&
    budgetPercentage >= 80 &&
    budgetPercentage < 100;

  // Filtered summary
  const filteredTotal = filteredExpenses.reduce(
    (total, expense) => total + Number(expense.amount || 0),
    0
  );

  const filteredCount = filteredExpenses.length;

  const filteredAverage = filteredCount
    ? filteredTotal / filteredCount
    : 0;

  // Category data
  const categoryData = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        _id: category,
        total: filteredExpenses
          .filter((expense) => expense.category === category)
          .reduce(
            (total, expense) => total + Number(expense.amount || 0),
            0
          ),
      })).filter((item) => item.total > 0),
    [filteredExpenses]
  );

  const filteredSummary = {
    totalExpenses: filteredTotal,
    transactionCount: filteredCount,
    averageExpense: filteredAverage,
    categorySummary: categoryData,
  };

  // Financial insights
  const topCategory = [...categoryData].sort(
    (a, b) => b.total - a.total
  )[0];

  const highestExpense = filteredExpenses.reduce(
    (highest, expense) =>
      Number(expense.amount) > Number(highest?.amount || 0)
        ? expense
        : highest,
    null
  );

  const uniqueExpenseDays = new Set(
    filteredExpenses.map((expense) => dateKey(expense.date))
  );

  const averageDailySpending =
    uniqueExpenseDays.size > 0
      ? filteredTotal / uniqueExpenseDays.size
      : 0;

  const topCategoryPercentage =
    filteredTotal > 0 && topCategory
      ? (topCategory.total / filteredTotal) * 100
      : 0;

  // Spending alerts
  const spendingAlerts = [];

  if (topCategory && topCategoryPercentage >= 40) {
    spendingAlerts.push({
      title: "High category spending",
      message: `${topCategory._id} accounts for ${topCategoryPercentage.toFixed(
        1
      )}% of your filtered spending. Review this category to identify possible savings.`,
    });
  }

  if (
    highestExpense &&
    filteredAverage > 0 &&
    Number(highestExpense.amount) >= filteredAverage * 2
  ) {
    spendingAlerts.push({
      title: "Large transaction detected",
      message: `Your largest transaction of ${formatCurrency(
        highestExpense.amount
      )} is at least twice your average expense.`,
    });
  }

  if (monthlyBudgetAmount > 0 && budgetPercentage >= 80) {
    spendingAlerts.push({
      title: budgetExceeded
        ? "Monthly budget exceeded"
        : "Budget nearing limit",
      message: budgetExceeded
        ? `You have exceeded your monthly budget by ${formatCurrency(
            Math.abs(budgetRemaining)
          )}.`
        : `You have used ${budgetPercentage.toFixed(
            1
          )}% of your monthly budget.`,
    });
  }

  // Filters
  const resetFilters = () => {
    setSearch("");
    setDateRange("all");
    setCategoryFilter("all");
    setCustomStartDate("");
    setCustomEndDate("");
  };

  // Expense modal
  const openAddModal = () => {
    if (saving) return;

    setEditingExpense(null);
    setForm({ ...emptyForm, date: today() });
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (expense) => {
    if (saving || !validateId(expense?._id)) {
      setError("Invalid expense record.");
      return;
    }

    setEditingExpense(expense);

    setForm({
      amount: String(expense.amount ?? ""),
      category: expense.category,
      date: dateKey(expense.date),
      description: expense.description || "",
      paymentMethod: expense.paymentMethod || "UPI",
    });

    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saveLock.current) return;

    setModalOpen(false);
    setEditingExpense(null);
    setForm({ ...emptyForm, date: today() });
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Create / update expense
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saveLock.current) return;

    const validationErrors = validateExpense(form);

    if (validationErrors.length > 0) {
      setError(validationErrors.join(" "));
      return;
    }

    if (editingExpense && !validateId(editingExpense._id)) {
      setError("Invalid expense ID.");
      return;
    }

    saveLock.current = true;
    setSaving(true);
    setError("");

    const expenseData = {
      amount: Number(form.amount),
      category: form.category,
      date: form.date,
      description: form.description.trim(),
      paymentMethod: form.paymentMethod,
    };

    try {
      if (editingExpense) {
        await updateExpense(editingExpense._id, expenseData);
      } else {
        await createExpense(expenseData);
      }

      setModalOpen(false);
      setEditingExpense(null);
      setForm({ ...emptyForm, date: today() });

      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.errors?.join(", ") ||
          err.response?.data?.message ||
          err.message ||
          "Unable to save the expense."
      );
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  // Delete expense
  const handleDelete = async (expense) => {
    if (deleteLock.current) return;

    if (!validateId(expense?._id)) {
      setError("Invalid expense ID.");
      return;
    }

    const confirmed = window.confirm(
      `Delete the expense "${expense.description || expense.category}"?`
    );

    if (!confirmed) return;

    deleteLock.current = true;
    setDeletingId(expense._id);
    setError("");

    try {
      await deleteExpense(expense._id);
      await loadDashboard();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to delete the expense."
      );
    } finally {
      deleteLock.current = false;
      setDeletingId(null);
    }
  };

  const navigate = (page) => {
    setActivePage(page);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] text-slate-800">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white p-6 transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <Wallet size={23} />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight">ExpenseFlow</h1>
            <p className="text-xs text-slate-400">Personal finance</p>
          </div>

          <button
            type="button"
            className="ml-auto lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-10">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Menu
          </p>

          <nav className="space-y-2">
            <NavButton
              active={activePage === "Dashboard"}
              icon={<LayoutDashboard size={19} />}
              label="Dashboard"
              onClick={() => navigate("Dashboard")}
            />

            <button
              type="button"
              onClick={() => {
                navigate("Dashboard");

                requestAnimationFrame(() => {
                  document.getElementById("transactions")?.scrollIntoView({
                    behavior: "smooth",
                  });
                });
              }}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ReceiptText size={19} />
              Transactions
            </button>

            <NavButton
              active={activePage === "Budget"}
              icon={<Wallet size={19} />}
              label="Budget"
              onClick={() => navigate("Budget")}
            />

            <NavButton
              active={activePage === "Income"}
              icon={<ArrowUpRight size={19} />}
              label="Income"
              onClick={() => navigate("Income")}
            />

            <NavButton
              active={activePage === "Financial"}
              icon={<TrendingUp size={19} />}
              label="Financial Overview"
              onClick={() => navigate("Financial")}
            />

            <NavButton
              active={activePage === "Savings"}
              icon={<Target size={19} />}
              label="Savings Goals"
              onClick={() => navigate("Savings")}
            />

            <NavButton
              active={activePage === "Recurring"}
              icon={<Repeat size={19} />}
              label="Recurring Transactions"
              onClick={() => navigate("Recurring")}
            />

            <NavButton
              active={activePage === "Reports"}
              icon={<FileText size={19} />}
              label="Reports & Export"
              onClick={() => navigate("Reports")}
            />
          </nav>
        </div>

        <div className="mt-auto rounded-2xl bg-indigo-50 p-4">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
            <TrendingUp size={20} />
          </div>

          <p className="text-sm font-semibold text-slate-800">
            Track your money
          </p>

          <p className="mt-1 text-xs leading-5 text-slate-500">
            Keep your expenses organized and understand your spending.
          </p>

          <button
            type="button"
            onClick={openAddModal}
            disabled={saving}
            className="mt-4 w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Add expense
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="min-h-screen lg:ml-64">
        {/* Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-5 py-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu size={21} />
            </button>

            <div>
              <p className="text-xs text-slate-400">Personal finance</p>
              <h2 className="text-lg font-bold">
                {activePage === "Budget"
                  ? "Budget"
                  : activePage === "Income"
                  ? "Income"
                  : activePage === "Financial"
                  ? "Financial Overview"
                  : activePage === "Savings"
                  ? "Savings Goals"
                  : activePage === "Recurring"
                  ? "Recurring Transactions"
                  : activePage === "Reports"
                  ? "Reports & Export"
                  : "Dashboard"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">Personal Account</p>
              <p className="text-xs text-slate-400">Expense tracker</p>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700">
              P
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-7 p-5 md:p-8">
          {/* Page routing */}
          {activePage === "Budget" ? (
            <BudgetPage />
          ) : activePage === "Income" ? (
            <IncomePage />
          ) : activePage === "Financial" ? (
            <FinancialOverview />
          ) : activePage === "Savings" ? (
            <SavingsGoalsPage />
          ) : activePage === "Recurring" ? (
            <RecurringTransactionsPage />
          ) : activePage === "Reports" ? (
            <ReportsPage />
          ) : (
            <>
              {/* Welcome */}
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                    Your expenses at a glance
                  </h1>
                  <p className="mt-2 text-sm text-slate-500">
                    Manage, review and track your spending.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openAddModal}
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Plus size={18} />
                  Add expense
                </button>
              </section>

              {/* Error */}
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
                >
                  {error}
                </div>
              )}

              {/* Loading */}
              {loading ? (
                <div className="flex min-h-64 items-center justify-center">
                  <LoaderCircle
                    className="animate-spin text-indigo-600"
                    size={32}
                  />
                </div>
              ) : (
                <>
                  {/* Summary cards */}
                  <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    <SummaryCard
                      title="Total Expenses"
                      value={formatCurrency(filteredSummary.totalExpenses)}
                      icon={<Wallet size={20} />}
                      color="indigo"
                      subtitle="Filtered expense total"
                    />

                    <SummaryCard
                      title="Transactions"
                      value={filteredSummary.transactionCount}
                      icon={<ReceiptText size={20} />}
                      color="teal"
                      subtitle="Filtered transactions"
                    />

                    <SummaryCard
                      title="Average Expense"
                      value={formatCurrency(filteredSummary.averageExpense)}
                      icon={<TrendingUp size={20} />}
                      color="amber"
                      subtitle="Average per transaction"
                    />
                  </section>

                  {/* Monthly budget overview */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-lg font-semibold">
                          Monthly Budget Overview
                        </h3>
                        <p className="mt-1 text-sm text-slate-500">
                          Your budget and spending for this month
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate("Budget")}
                        className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                      >
                        Manage Budget
                      </button>
                    </div>

                    {budgetLoading ? (
                      <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
                        <LoaderCircle size={18} className="animate-spin" />
                        Loading budget...
                      </div>
                    ) : budgetError ? (
                      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                        {budgetError}
                      </div>
                    ) : monthlyBudgetAmount <= 0 ? (
                      <div className="mt-5 rounded-xl bg-slate-50 p-5">
                        <p className="text-sm text-slate-600">
                          No monthly budget has been configured yet.
                        </p>

                        <button
                          type="button"
                          onClick={() => navigate("Budget")}
                          className="mt-3 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                          Configure your budget →
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <div className="rounded-xl bg-indigo-50 p-4">
                            <p className="text-sm text-slate-500">
                              Monthly Budget
                            </p>
                            <p className="mt-2 text-xl font-bold text-indigo-700">
                              {formatCurrency(monthlyBudgetAmount)}
                            </p>
                          </div>

                          <div className="rounded-xl bg-amber-50 p-4">
                            <p className="text-sm text-slate-500">
                              Total Spent
                            </p>
                            <p className="mt-2 text-xl font-bold text-amber-700">
                              {formatCurrency(monthlySpent)}
                            </p>
                          </div>

                          <div
                            className={`rounded-xl p-4 ${
                              budgetRemaining < 0
                                ? "bg-red-50"
                                : "bg-emerald-50"
                            }`}
                          >
                            <p className="text-sm text-slate-500">
                              Remaining Budget
                            </p>

                            <p
                              className={`mt-2 text-xl font-bold ${
                                budgetRemaining < 0
                                  ? "text-red-700"
                                  : "text-emerald-700"
                              }`}
                            >
                              {formatCurrency(budgetRemaining)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-6">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <p className="text-sm font-medium text-slate-600">
                              Monthly budget progress
                            </p>

                            <p
                              className={`text-sm font-bold ${
                                budgetExceeded
                                  ? "text-red-600"
                                  : budgetWarning
                                  ? "text-amber-600"
                                  : "text-indigo-600"
                              }`}
                            >
                              {budgetPercentage.toFixed(1)}%
                            </p>
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                budgetExceeded
                                  ? "bg-red-500"
                                  : budgetWarning
                                  ? "bg-amber-500"
                                  : "bg-indigo-600"
                              }`}
                              style={{
                                width: `${Math.min(budgetPercentage, 100)}%`,
                              }}
                            />
                          </div>

                          <div className="mt-2 flex justify-between text-xs text-slate-400">
                            <span>{formatCurrency(monthlySpent)}</span>
                            <span>{formatCurrency(monthlyBudgetAmount)}</span>
                          </div>
                        </div>

                        {budgetExceeded && (
                          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                            <p className="font-semibold text-red-700">
                              Monthly budget exceeded!
                            </p>

                            <p className="mt-1 text-sm text-red-600">
                              You have exceeded your monthly budget by{" "}
                              {formatCurrency(Math.abs(budgetRemaining))}.
                            </p>
                          </div>
                        )}

                        {budgetWarning && (
                          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                            <p className="font-semibold text-amber-700">
                              Budget warning
                            </p>

                            <p className="mt-1 text-sm text-amber-700">
                              You have used {budgetPercentage.toFixed(1)}% of
                              your budget. Consider limiting further spending.
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </section>

                  {/* Category chart */}
                  <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                      <div className="mb-5">
                        <h3 className="font-semibold">
                          Spending by category
                        </h3>
                        <p className="mt-1 text-xs text-slate-400">
                          Expense distribution based on current filters
                        </p>
                      </div>

                      {categoryData.length === 0 ? (
                        <EmptyState message="Add expenses to view your category breakdown." />
                      ) : (
                        <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-2">
                          <div className="h-64 min-w-0">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={categoryData}
                                  dataKey="total"
                                  nameKey="_id"
                                  innerRadius={70}
                                  outerRadius={105}
                                  paddingAngle={3}
                                >
                                  {categoryData.map((item, index) => (
                                    <Cell
                                      key={item._id}
                                      fill={COLORS[index % COLORS.length]}
                                    />
                                  ))}
                                </Pie>

                                <Tooltip
                                  formatter={(value) =>
                                    formatCurrency(value)
                                  }
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>

                          <div className="space-y-4">
                            {categoryData.map((item, index) => (
                              <div
                                key={item._id}
                                className="flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3">
                                  <span
                                    className="h-3 w-3 rounded-full"
                                    style={{
                                      backgroundColor:
                                        COLORS[index % COLORS.length],
                                    }}
                                  />

                                  <span className="text-sm text-slate-600">
                                    {item._id}
                                  </span>
                                </div>

                                <span className="text-sm font-semibold">
                                  {formatCurrency(item.total)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Expense overview */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="font-semibold">Expense overview</h3>

                      <p className="mt-1 text-xs text-slate-400">
                        Spending based on current filters
                      </p>

                      <div className="mt-8">
                        <p className="text-xs text-slate-400">
                          Total recorded
                        </p>

                        <p className="mt-2 break-words text-2xl font-bold tracking-tight">
                          {formatCurrency(filteredSummary.totalExpenses)}
                        </p>
                      </div>

                      <div className="mt-6 rounded-xl bg-slate-50 p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                            <ReceiptText size={19} />
                          </div>

                          <div>
                            <p className="text-xs text-slate-400">
                              Transactions
                            </p>

                            <p className="text-lg font-semibold">
                              {filteredSummary.transactionCount}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl bg-slate-50 p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                            <TrendingUp size={19} />
                          </div>

                          <div>
                            <p className="text-xs text-slate-400">
                              Average expense
                            </p>

                            <p className="text-lg font-semibold">
                              {formatCurrency(
                                filteredSummary.averageExpense
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Additional analytics */}
                  <AnalyticsCharts expenses={filteredExpenses} />

                  {/* Financial insights */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-5">
                      <h3 className="text-lg font-semibold">
                        Financial Insights
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">
                        Insights based on your current expense filters.
                      </p>
                    </div>

                    {filteredExpenses.length === 0 ? (
                      <EmptyState message="Add expenses to generate financial insights." />
                    ) : (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-xl bg-indigo-50 p-4">
                          <p className="text-sm font-medium text-indigo-600">
                            Highest spending category
                          </p>

                          <h4 className="mt-3 text-xl font-bold text-slate-800">
                            {topCategory?._id || "N/A"}
                          </h4>

                          <p className="mt-2 text-sm text-slate-600">
                            {formatCurrency(topCategory?.total || 0)}
                          </p>

                          <p className="mt-1 text-xs text-indigo-600">
                            {topCategoryPercentage.toFixed(1)}% of total
                            spending
                          </p>
                        </div>

                        <div className="rounded-xl bg-rose-50 p-4">
                          <p className="text-sm font-medium text-rose-600">
                            Largest transaction
                          </p>

                          <h4 className="mt-3 break-words text-xl font-bold text-slate-800">
                            {formatCurrency(highestExpense?.amount || 0)}
                          </h4>

                          <p className="mt-2 text-sm text-slate-600">
                            {highestExpense?.description ||
                              highestExpense?.category ||
                              "N/A"}
                          </p>

                          {highestExpense && (
                            <p className="mt-1 text-xs text-rose-600">
                              {formatDate(highestExpense.date)}
                            </p>
                          )}
                        </div>

                        <div className="rounded-xl bg-amber-50 p-4">
                          <p className="text-sm font-medium text-amber-600">
                            Average daily spending
                          </p>

                          <h4 className="mt-3 break-words text-xl font-bold text-slate-800">
                            {formatCurrency(averageDailySpending)}
                          </h4>

                          <p className="mt-2 text-sm text-slate-600">
                            Based on {uniqueExpenseDays.size} spending day
                            {uniqueExpenseDays.size !== 1 ? "s" : ""}
                          </p>
                        </div>

                        <div className="rounded-xl bg-emerald-50 p-4">
                          <p className="text-sm font-medium text-emerald-600">
                            Total spending analyzed
                          </p>

                          <h4 className="mt-3 break-words text-xl font-bold text-slate-800">
                            {formatCurrency(filteredTotal)}
                          </h4>

                          <p className="mt-2 text-sm text-slate-600">
                            {filteredCount} transaction
                            {filteredCount !== 1 ? "s" : ""} analyzed
                          </p>
                        </div>
                      </div>
                    )}

                    {filteredExpenses.length > 0 && (
                      <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-4">
                        <h4 className="font-semibold text-slate-800">
                          Spending observation
                        </h4>

                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {topCategory
                            ? `Your highest spending category is ${topCategory._id}, accounting for ${topCategoryPercentage.toFixed(
                                1
                              )}% of your recorded spending.`
                            : "No category spending data available."}
                        </p>

                        {topCategoryPercentage >= 50 && (
                          <p className="mt-2 text-sm leading-6 text-amber-600">
                            More than half of your recorded spending is
                            concentrated in one category. Review this category
                            to identify possible savings.
                          </p>
                        )}

                        {topCategoryPercentage < 50 && (
                          <p className="mt-2 text-sm leading-6 text-emerald-600">
                            Your spending is distributed across multiple
                            categories.
                          </p>
                        )}
                      </div>
                    )}
                  </section>

                  {/* Spending alerts */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-5">
                      <h3 className="text-lg font-semibold">
                        Smart Spending Alerts
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">
                        Automatic spending warnings based on your transactions.
                      </p>
                    </div>

                    {filteredExpenses.length === 0 ? (
                      <EmptyState message="Add expenses to monitor spending patterns." />
                    ) : spendingAlerts.length === 0 ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                        <p className="font-semibold text-emerald-700">
                          No spending alerts
                        </p>

                        <p className="mt-2 text-sm text-emerald-600">
                          No unusual spending patterns were detected in the
                          currently filtered expenses.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {spendingAlerts.map((alert, index) => (
                          <div
                            key={index}
                            className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
                          >
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                              <TrendingUp size={20} />
                            </div>

                            <div>
                              <h4 className="font-semibold text-amber-800">
                                {alert.title}
                              </h4>

                              <p className="mt-1 text-sm leading-6 text-amber-700">
                                {alert.message}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Transactions */}
                  <section
                    id="transactions"
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    {/* Filters */}
                    <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-5 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-500">
                          Date range
                        </label>

                        <select
                          value={dateRange}
                          onChange={(e) => setDateRange(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                        >
                          <option value="all">All time</option>
                          <option value="today">Today</option>
                          <option value="week">This week (Mon–today)</option>
                          <option value="month">This month</option>
                          <option value="custom">Custom range</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-500">
                          Category
                        </label>

                        <select
                          value={categoryFilter}
                          onChange={(e) =>
                            setCategoryFilter(e.target.value)
                          }
                          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                        >
                          <option value="all">All categories</option>

                          {CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                      </div>

                      {dateRange === "custom" ? (
                        <>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">
                              From
                            </label>

                            <input
                              type="date"
                              value={customStartDate}
                              onChange={(e) =>
                                setCustomStartDate(e.target.value)
                              }
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">
                              To
                            </label>

                            <input
                              type="date"
                              value={customEndDate}
                              onChange={(e) =>
                                setCustomEndDate(e.target.value)
                              }
                              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
                            />
                          </div>
                        </>
                      ) : (
                        <div className="flex items-end lg:col-span-2">
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                          >
                            Reset filters
                          </button>
                        </div>
                      )}

                      {dateRange === "custom" && (
                        <div className="flex items-end sm:col-span-2 lg:col-span-2">
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                          >
                            Reset filters
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Search */}
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="font-semibold">
                          Recent transactions
                        </h3>

                        <p className="mt-1 text-xs text-slate-400">
                          Manage your expense records
                        </p>
                      </div>

                      <div className="relative w-full sm:max-w-xs">
                        <Search
                          size={17}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />

                        <input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Search expenses..."
                          className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                        />
                      </div>
                    </div>

                    {/* Table */}
                    {filteredExpenses.length === 0 ? (
                      <EmptyState
                        message={
                          search ||
                          dateRange !== "all" ||
                          categoryFilter !== "all"
                            ? "No expenses match the current filters."
                            : "No transactions yet. Add your first expense."
                        }
                      />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px]">
                          <thead>
                            <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                              <th className="px-5 py-4">Expense</th>
                              <th className="px-5 py-4">Category</th>
                              <th className="px-5 py-4">Date</th>
                              <th className="px-5 py-4">Payment</th>
                              <th className="px-5 py-4 text-right">
                                Amount
                              </th>
                              <th className="px-5 py-4 text-right">
                                Actions
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {filteredExpenses.map((expense) => (
                              <tr
                                key={expense._id}
                                className="border-t border-slate-100 transition hover:bg-slate-50/70"
                              >
                                <td className="px-5 py-4">
                                  <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                      <ArrowDownLeft size={18} />
                                    </div>

                                    <div>
                                      <p className="text-sm font-semibold">
                                        {expense.description ||
                                          expense.category}
                                      </p>

                                      <p className="mt-1 text-xs text-slate-400">
                                        Expense
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="px-5 py-4">
                                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                                    {expense.category}
                                  </span>
                                </td>

                                <td className="px-5 py-4 text-sm text-slate-500">
                                  {formatDate(expense.date)}
                                </td>

                                <td className="px-5 py-4 text-sm text-slate-500">
                                  {expense.paymentMethod}
                                </td>

                                <td className="px-5 py-4 text-right">
                                  <span className="text-sm font-semibold text-slate-800">
                                    {formatCurrency(expense.amount)}
                                  </span>
                                </td>

                                <td className="px-5 py-4">
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openEditModal(expense)
                                      }
                                      title="Edit expense"
                                      disabled={
                                        saving || deletingId !== null
                                      }
                                      className="rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-40"
                                    >
                                      <Pencil size={17} />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDelete(expense)
                                      }
                                      title="Delete expense"
                                      disabled={
                                        saving || deletingId !== null
                                      }
                                      className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                                    >
                                      {deletingId === expense._id ? (
                                        <LoaderCircle
                                          size={17}
                                          className="animate-spin"
                                        />
                                      ) : (
                                        <Trash2 size={17} />
                                      )}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Table footer */}
                    <div className="border-t border-slate-100 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-400">
                          Showing {filteredExpenses.length} transaction
                          {filteredExpenses.length !== 1 ? "s" : ""}
                        </p>

                        <p className="text-sm font-semibold text-slate-700">
                          Filtered total: {formatCurrency(filteredTotal)}
                        </p>
                      </div>
                    </div>
                  </section>
                </>
              )}
            </>
          )}
        </div>
      </main>

      {/* Add/Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {editingExpense
                    ? "Edit expense"
                    : "Add new expense"}
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                  Enter your transaction details
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-40"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="expense-amount"
                  className="mb-2 block text-sm font-medium"
                >
                  Amount (₹)
                </label>

                <input
                  id="expense-amount"
                  type="number"
                  name="amount"
                  min="0.01"
                  max={MAX_AMOUNT}
                  step="0.01"
                  value={form.amount}
                  onChange={handleFormChange}
                  placeholder="Enter amount"
                  required
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="expense-category"
                    className="mb-2 block text-sm font-medium"
                  >
                    Category
                  </label>

                  <select
                    id="expense-category"
                    name="category"
                    value={form.category}
                    onChange={handleFormChange}
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400 disabled:bg-slate-50"
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="expense-date"
                    className="mb-2 block text-sm font-medium"
                  >
                    Date
                  </label>

                  <input
                    id="expense-date"
                    type="date"
                    name="date"
                    value={form.date}
                    onChange={handleFormChange}
                    required
                    disabled={saving}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="expense-payment"
                  className="mb-2 block text-sm font-medium"
                >
                  Payment method
                </label>

                <select
                  id="expense-payment"
                  name="paymentMethod"
                  value={form.paymentMethod}
                  onChange={handleFormChange}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400 disabled:bg-slate-50"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="expense-description"
                  className="mb-2 block text-sm font-medium"
                >
                  Description
                </label>

                <textarea
                  id="expense-description"
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  rows={3}
                  placeholder="What was this expense for?"
                  disabled={saving}
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400 disabled:bg-slate-50"
                />

                <p className="mt-1 text-right text-xs text-slate-400">
                  {form.description.length}/{MAX_DESCRIPTION_LENGTH}
                </p>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && (
                    <LoaderCircle size={17} className="animate-spin" />
                  )}

                  {editingExpense
                    ? saving
                      ? "Updating..."
                      : "Update expense"
                    : saving
                    ? "Saving..."
                    : "Save expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// Navigation button
function NavButton({ active, icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
        active
          ? "bg-indigo-50 text-indigo-600"
          : "text-slate-500 hover:bg-slate-50"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// Summary card
function SummaryCard({ title, value, icon, color, subtitle }) {
  const styles = {
    indigo: "bg-indigo-50 text-indigo-600",
    teal: "bg-teal-50 text-teal-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>

        <div className={`rounded-xl p-3 ${styles[color] || styles.indigo}`}>
          {icon}
        </div>
      </div>

      <h3 className="mt-5 break-words text-2xl font-bold tracking-tight md:text-3xl">
        {value}
      </h3>

      <div className="mt-3 flex items-center gap-2">
        <ArrowUpRight size={15} className="text-slate-400" />
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

// Empty state
function EmptyState({ message }) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center px-5 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <ReceiptText size={22} />
      </div>

      <p className="mt-4 max-w-sm text-sm text-slate-500">{message}</p>
    </div>
  );
}

export default App;