import { useEffect, useRef, useState } from "react";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  RefreshCw,
  LoaderCircle,
  ArrowUpRight,
  ArrowDownLeft,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

const API_BASE = "http://localhost:5000/api";
const REQUEST_TIMEOUT = 10000;
const MAX_AMOUNT = 1_000_000_000;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);

const parseDate = (value) => {
  if (!value) return null;

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (date) => {
  const parsed = parseDate(date);

  return parsed
    ? parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Invalid date";
};

const normalizeRecords = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.incomes)) return response.incomes;
  if (Array.isArray(response?.expenses)) return response.expenses;
  if (Array.isArray(response?.records)) return response.records;

  return [];
};

const normalizeText = (value, fallback = "Other", maxLength = 200) => {
  if (typeof value !== "string") return fallback;

  const result = value.trim().slice(0, maxLength);
  return result || fallback;
};

const normalizeCategory = (value) => {
  if (value && typeof value === "object") {
    value = value.name;
  }

  return normalizeText(value, "Other", 100);
};

const normalizeFinancialRecords = (records) => {
  if (!Array.isArray(records)) return [];

  return records.reduce((normalized, record) => {
    if (!record || typeof record !== "object") {
      return normalized;
    }

    const amount = Number(record.amount);
    const date = parseDate(record.date);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT ||
      date === null
    ) {
      return normalized;
    }

    normalized.push({
      ...record,
      amount,
      category: normalizeCategory(record.category),
      description: normalizeText(record.description, "", 200),
      source: normalizeText(record.source, "", 100),
    });

    return normalized;
  }, []);
};

const getMonthKey = (date) => {
  const d = parseDate(date);

  if (!d) return "";

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const getMonthLabel = (date) => {
  const d = parseDate(date);

  return d
    ? d.toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit",
      })
    : "";
};

const apiRequest = async (url, signal) => {
  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  const abortParent = () => controller.abort();

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", abortParent, {
        once: true,
      });
    }
  }

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(
        response.status >= 500
          ? "Server error. Please try again later."
          : "Unable to retrieve financial records."
      );
    }

    return await response.json();
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }

    if (controller.signal.aborted) {
      throw new Error("Request timed out. Please try again.");
    }

    if (error instanceof SyntaxError) {
      throw new Error("Invalid server response.");
    }

    if (error instanceof TypeError) {
      throw new Error(
        "Unable to connect to the server. Check your connection."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);

    if (signal) {
      signal.removeEventListener("abort", abortParent);
    }
  }
};

function FinancialOverview() {
  const [incomes, setIncomes] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const mountedRef = useRef(false);
  const requestIdRef = useRef(0);
  const activeControllerRef = useRef(null);

  const loadFinancialData = async () => {
    if (!mountedRef.current) return;

    activeControllerRef.current?.abort();

    const controller = new AbortController();
    activeControllerRef.current = controller;

    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError("");

    try {
      const [incomeResponse, expenseResponse] = await Promise.all([
        apiRequest(`${API_BASE}/income`, controller.signal),
        apiRequest(`${API_BASE}/expenses`, controller.signal),
      ]);

      const incomeRecords = normalizeFinancialRecords(
        normalizeRecords(incomeResponse)
      );

      const expenseRecords = normalizeFinancialRecords(
        normalizeRecords(expenseResponse)
      );

      if (
        mountedRef.current &&
        !controller.signal.aborted &&
        requestId === requestIdRef.current
      ) {
        setIncomes(incomeRecords);
        setExpenses(expenseRecords);
      }
    } catch (err) {
      if (
        mountedRef.current &&
        !controller.signal.aborted &&
        requestId === requestIdRef.current
      ) {
        setError(
          err.message || "Unable to load your financial information."
        );
      }
    } finally {
      if (
        mountedRef.current &&
        requestId === requestIdRef.current
      ) {
        setLoading(false);
        activeControllerRef.current = null;
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;

    loadFinancialData();

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;

      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, []);

  // Overall totals
  const totalIncome = incomes.reduce(
    (total, income) => total + Number(income.amount),
    0
  );

  const totalExpenses = expenses.reduce(
    (total, expense) => total + Number(expense.amount),
    0
  );

  const netBalance = totalIncome - totalExpenses;

  const savingsRate =
    totalIncome > 0 ? (netBalance / totalIncome) * 100 : 0;

  // Current month
  const currentMonth = getMonthKey(new Date());

  const currentMonthIncome = incomes
    .filter((income) => getMonthKey(income.date) === currentMonth)
    .reduce((total, income) => total + Number(income.amount), 0);

  const currentMonthExpenses = expenses
    .filter((expense) => getMonthKey(expense.date) === currentMonth)
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const currentMonthBalance =
    currentMonthIncome - currentMonthExpenses;

  // Last six months cash flow
  const monthlyData = [];

  for (let i = 5; i >= 0; i--) {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - i);

    const monthKey = getMonthKey(date);

    const monthIncome = incomes
      .filter((income) => getMonthKey(income.date) === monthKey)
      .reduce((total, income) => total + Number(income.amount), 0);

    const monthExpenses = expenses
      .filter((expense) => getMonthKey(expense.date) === monthKey)
      .reduce((total, expense) => total + Number(expense.amount), 0);

    monthlyData.push({
      month: getMonthLabel(date),
      income: monthIncome,
      expenses: monthExpenses,
      balance: monthIncome - monthExpenses,
    });
  }

  // Latest financial records
  const recentTransactions = [
    ...incomes.map((income) => ({
      ...income,
      type: "Income",
      transactionTitle: normalizeText(
        income.source || income.description || income.category,
        "Income"
      ),
      category: normalizeCategory(income.category),
    })),
    ...expenses.map((expense) => ({
      ...expense,
      type: "Expense",
      transactionTitle: normalizeText(
        expense.description || expense.category,
        "Expense"
      ),
      category: normalizeCategory(expense.category),
    })),
  ]
    .sort((a, b) => {
      const dateA = parseDate(a.date)?.getTime() ?? 0;
      const dateB = parseDate(b.date)?.getTime() ?? 0;

      return dateB - dateA;
    })
    .slice(0, 8);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <LoaderCircle size={32} className="animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
        <p className="font-semibold text-red-700">
          Financial overview unavailable
        </p>

        <p className="mt-2 text-sm text-red-600">{error}</p>

        <button
          onClick={loadFinancialData}
          disabled={loading}
          className="mt-4 flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <RefreshCw size={16} />
          )}
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            Financial Overview
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Understand your income, expenses and financial balance.
          </p>
        </div>

        <button
          onClick={loadFinancialData}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : (
            <RefreshCw size={17} />
          )}
          Refresh data
        </button>
      </section>

      {/* Financial summary */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Income"
          value={formatCurrency(totalIncome)}
          subtitle={`${incomes.length} income records`}
          icon={<TrendingUp size={21} />}
          color="emerald"
        />

        <SummaryCard
          title="Total Expenses"
          value={formatCurrency(totalExpenses)}
          subtitle={`${expenses.length} expense records`}
          icon={<TrendingDown size={21} />}
          color="rose"
        />

        <SummaryCard
          title="Net Balance"
          value={formatCurrency(netBalance)}
          subtitle="Income minus expenses"
          icon={<Wallet size={21} />}
          color={netBalance >= 0 ? "indigo" : "rose"}
        />

        <SummaryCard
          title="Savings Rate"
          value={`${savingsRate.toFixed(1)}%`}
          subtitle="Net balance as a percentage of income"
          icon={<PiggyBank size={21} />}
          color={savingsRate >= 0 ? "amber" : "rose"}
        />
      </section>

      {/* Current month */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h3 className="text-lg font-semibold">
            This Month's Cash Flow
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            Income and expenses recorded during the current month.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl bg-emerald-50 p-4">
            <p className="text-sm text-slate-500">Monthly Income</p>

            <p className="mt-2 break-words text-xl font-bold text-emerald-700">
              {formatCurrency(currentMonthIncome)}
            </p>
          </div>

          <div className="rounded-xl bg-rose-50 p-4">
            <p className="text-sm text-slate-500">Monthly Expenses</p>

            <p className="mt-2 break-words text-xl font-bold text-rose-700">
              {formatCurrency(currentMonthExpenses)}
            </p>
          </div>

          <div
            className={`rounded-xl p-4 ${
              currentMonthBalance >= 0 ? "bg-indigo-50" : "bg-amber-50"
            }`}
          >
            <p className="text-sm text-slate-500">
              Monthly Net Balance
            </p>

            <p
              className={`mt-2 break-words text-xl font-bold ${
                currentMonthBalance >= 0
                  ? "text-indigo-700"
                  : "text-amber-700"
              }`}
            >
              {formatCurrency(currentMonthBalance)}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-medium text-slate-700">
            {currentMonthBalance > 0
              ? "Your income is higher than your expenses this month."
              : currentMonthBalance < 0
                ? "Your expenses are higher than your income this month."
                : "Your income and expenses are equal this month."}
          </p>
        </div>
      </section>

      {/* Cash flow chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-6">
          <h3 className="text-lg font-semibold">Monthly Cash Flow</h3>

          <p className="mt-1 text-sm text-slate-400">
            Income versus expenses over the last six months.
          </p>
        </div>

        {monthlyData.every(
          (item) => item.income === 0 && item.expenses === 0
        ) ? (
          <div className="flex min-h-64 items-center justify-center text-center text-sm text-slate-400">
            Add income and expenses to view the cash flow chart.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 10, right: 10, left: 10, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />

                <XAxis dataKey="month" />

                <YAxis
                  tickFormatter={(value) =>
                    value >= 100000
                      ? `₹${(value / 100000).toFixed(1)}L`
                      : value >= 1000
                        ? `₹${(value / 1000).toFixed(1)}k`
                        : `₹${value}`
                  }
                />

                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                  }}
                />

                <Legend />

                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#10B981"
                  radius={[6, 6, 0, 0]}
                />

                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#F43F5E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Monthly balance */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h3 className="text-lg font-semibold">
            Monthly Net Balance
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            Monthly income remaining after expenses.
          </p>
        </div>

        <div className="space-y-4">
          {monthlyData.map((item, index) => (
            <div key={`${item.month}-${index}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-600">
                  {item.month}
                </span>

                <span
                  className={`text-sm font-semibold ${
                    item.balance >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                >
                  {formatCurrency(item.balance)}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                {item.income > 0 && (
                  <div
                    className={`h-full rounded-full ${
                      item.balance >= 0
                        ? "bg-emerald-500"
                        : "bg-rose-500"
                    }`}
                    style={{
                      width: `${Math.min(
                        (Math.abs(item.balance) /
                          Math.max(item.income, item.expenses, 1)) *
                          100,
                        100
                      )}%`,
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent financial transactions */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h3 className="text-lg font-semibold">
            Recent Financial Records
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            Latest income and expense transactions.
          </p>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="flex min-h-52 items-center justify-center px-5 text-center text-sm text-slate-400">
            No income or expense records available.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-4">Transaction</th>
                  <th className="px-5 py-4">Category</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4 text-right">Amount</th>
                </tr>
              </thead>

              <tbody>
                {recentTransactions.map((transaction, index) => (
                  <tr
                    key={`${transaction.type}-${transaction._id || index}`}
                    className="border-t border-slate-100 transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                            transaction.type === "Income"
                              ? "bg-emerald-50 text-emerald-600"
                              : "bg-rose-50 text-rose-600"
                          }`}
                        >
                          {transaction.type === "Income" ? (
                            <ArrowUpRight size={18} />
                          ) : (
                            <ArrowDownLeft size={18} />
                          )}
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {transaction.transactionTitle}
                          </p>

                          <p
                            className={`mt-1 text-xs ${
                              transaction.type === "Income"
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {transaction.type}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                        {transaction.category || "Other"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-500">
                      {formatDate(transaction.date)}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <span
                        className={`text-sm font-semibold ${
                          transaction.type === "Income"
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {transaction.type === "Income" ? "+" : "-"}
                        {formatCurrency(transaction.amount)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ title, value, subtitle, icon, color }) {
  const styles = {
    emerald: "bg-emerald-50 text-emerald-600",
    rose: "bg-rose-50 text-rose-600",
    indigo: "bg-indigo-50 text-indigo-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{title}</p>

        <div className={`rounded-xl p-3 ${styles[color] || styles.indigo}`}>
          {icon}
        </div>
      </div>

      <h3 className="mt-5 break-words text-xl font-bold tracking-tight md:text-2xl">
        {value}
      </h3>

      <p className="mt-3 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}

export default FinancialOverview;