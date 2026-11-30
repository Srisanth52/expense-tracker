import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const MAX_AMOUNT = 1_000_000_000;

const formatCurrency = (amount) => {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "₹0";

  return `₹${value.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
};

const isValidDateKey = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

const getDateKey = (date) => {
  if (!date) return "";

  const dateString = String(date);

  // Date-only strings should not shift due to timezone.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return isValidDateKey(dateString) ? dateString : "";
  }

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) return "";

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  const result = `${year}-${month}-${day}`;

  return isValidDateKey(result) ? result : "";
};

const getMonthKey = (date) => {
  const key = getDateKey(date);

  if (!key) return "";

  return key.slice(0, 7);
};

const getMonthLabel = (monthKey) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monthKey))) {
    return "Invalid month";
  }

  const [year, month] = monthKey.split("-");

  return new Date(Number(year), Number(month) - 1).toLocaleString(
    "en-IN",
    {
      month: "short",
      year: "numeric",
    }
  );
};

const getDayLabel = (dateKey) => {
  if (!isValidDateKey(dateKey)) return "";

  const [year, month, day] = dateKey.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getPreviousMonthKey = (date) => {
  const previousMonth = new Date(
    date.getFullYear(),
    date.getMonth() - 1,
    1
  );

  return `${previousMonth.getFullYear()}-${String(
    previousMonth.getMonth() + 1
  ).padStart(2, "0")}`;
};

const isValidAmount = (value) => {
  const amount = Number(value);

  return (
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= MAX_AMOUNT
  );
};

const normalizeExpenses = (expenses) => {
  if (!Array.isArray(expenses)) return [];

  return expenses.filter((expense) => {
    if (!expense || typeof expense !== "object") {
      return false;
    }

    if (!getDateKey(expense.date)) {
      return false;
    }

    if (!isValidAmount(expense.amount)) {
      return false;
    }

    return true;
  });
};

export default function AnalyticsCharts({ expenses = [] }) {
  const analytics = useMemo(() => {
    const today = new Date();

    const currentMonthKey = `${today.getFullYear()}-${String(
      today.getMonth() + 1
    ).padStart(2, "0")}`;

    const previousMonthKey = getPreviousMonthKey(today);

    const safeExpenses = normalizeExpenses(expenses);

    const dailyGrouped = Object.create(null);
    const monthlyGrouped = Object.create(null);

    let currentMonthTotal = 0;
    let previousMonthTotal = 0;

    safeExpenses.forEach((expense) => {
      const dateKey = getDateKey(expense.date);
      const monthKey = getMonthKey(expense.date);
      const amount = Number(expense.amount);

      if (!dateKey || !monthKey || !isValidAmount(amount)) {
        return;
      }

      dailyGrouped[dateKey] =
        (dailyGrouped[dateKey] || 0) + amount;

      monthlyGrouped[monthKey] =
        (monthlyGrouped[monthKey] || 0) + amount;

      if (monthKey === currentMonthKey) {
        currentMonthTotal += amount;
      }

      if (monthKey === previousMonthKey) {
        previousMonthTotal += amount;
      }
    });

    // Daily trend: latest 14 recorded days
    const dailyData = Object.entries(dailyGrouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, amount]) => ({
        date: date.slice(5),
        amount: Number.isFinite(amount) ? amount : 0,
      }));

    // Monthly trend: latest 6 recorded months
    const monthlyData = Object.entries(monthlyGrouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, amount]) => ({
        month: getMonthLabel(month),
        amount: Number.isFinite(amount) ? amount : 0,
      }));

    // Highest spending day
    const highestSpendingDay = Object.entries(dailyGrouped).sort(
      ([, a], [, b]) => b - a
    )[0];

    const highestDay = highestSpendingDay
      ? {
          date: getDayLabel(highestSpendingDay[0]),
          amount: highestSpendingDay[1],
        }
      : null;

    // Average daily spending for current month
    const daysElapsed = today.getDate();

    const averageDailySpending =
      daysElapsed > 0 && Number.isFinite(currentMonthTotal)
        ? currentMonthTotal / daysElapsed
        : 0;

    // Monthly comparison
    let percentageChange = 0;

    if (previousMonthTotal > 0) {
      percentageChange =
        ((currentMonthTotal - previousMonthTotal) /
          previousMonthTotal) *
        100;
    } else if (currentMonthTotal > 0) {
      percentageChange = 100;
    }

    const comparisonData = [
      {
        month: "Previous Month",
        amount: previousMonthTotal,
      },
      {
        month: "Current Month",
        amount: currentMonthTotal,
      },
    ];

    const dailyTotal = dailyData.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const monthlyTotal = monthlyData.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    return {
      dailyData,
      monthlyData,
      dailyTotal,
      monthlyTotal,
      currentMonthTotal,
      previousMonthTotal,
      percentageChange,
      averageDailySpending,
      highestDay,
      comparisonData,
      currentMonthKey,
      previousMonthKey,
    };
  }, [expenses]);

  const {
    dailyData,
    monthlyData,
    dailyTotal,
    monthlyTotal,
    currentMonthTotal,
    previousMonthTotal,
    percentageChange,
    averageDailySpending,
    highestDay,
    comparisonData,
    currentMonthKey,
    previousMonthKey,
  } = analytics;

  const isSpendingIncreased = currentMonthTotal > previousMonthTotal;

  return (
    <div className="space-y-6">
      {/* Monthly Spending Comparison */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-800">
            Monthly Spending Comparison
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Compare your current month's expenses with the previous month
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-5">
            <p className="text-sm text-gray-500">
              {getMonthLabel(previousMonthKey)}
            </p>

            <p className="text-2xl font-bold text-gray-800 mt-2">
              {formatCurrency(previousMonthTotal)}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-5">
            <p className="text-sm text-gray-500">
              {getMonthLabel(currentMonthKey)}
            </p>

            <p className="text-2xl font-bold text-gray-800 mt-2">
              {formatCurrency(currentMonthTotal)}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-gray-50 border border-gray-200 p-5 mb-6">
          <p className="text-sm text-gray-500 mb-2">
            Monthly spending change
          </p>

          {previousMonthTotal === 0 && currentMonthTotal === 0 ? (
            <p className="text-gray-600 font-medium">
              No spending recorded for these months
            </p>
          ) : (
            <div>
              <p
                className={`text-2xl font-bold ${
                  isSpendingIncreased
                    ? "text-red-600"
                    : currentMonthTotal < previousMonthTotal
                    ? "text-green-600"
                    : "text-gray-800"
                }`}
              >
                {currentMonthTotal > previousMonthTotal
                  ? "+"
                  : currentMonthTotal < previousMonthTotal
                  ? "-"
                  : ""}
                {formatCurrency(
                  Math.abs(currentMonthTotal - previousMonthTotal)
                )}
              </p>

              <p className="text-sm mt-2 text-gray-600">
                {previousMonthTotal === 0 &&
                currentMonthTotal > 0 ? (
                  "Spending recorded this month, with no spending recorded in the previous month."
                ) : currentMonthTotal > previousMonthTotal ? (
                  <>
                    Spending increased by{" "}
                    <span className="font-semibold text-red-600">
                      {percentageChange.toFixed(1)}%
                    </span>{" "}
                    compared with the previous month.
                  </>
                ) : currentMonthTotal < previousMonthTotal ? (
                  <>
                    Spending decreased by{" "}
                    <span className="font-semibold text-green-600">
                      {Math.abs(percentageChange).toFixed(1)}%
                    </span>{" "}
                    compared with the previous month.
                  </>
                ) : (
                  "Your spending is the same as the previous month."
                )}
              </p>
            </div>
          )}
        </div>

        {comparisonData.every((item) => item.amount === 0) ? (
          <div className="h-64 flex items-center justify-center text-gray-400">
            No comparison data available
          </div>
        ) : (
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="month" />

                <YAxis />

                <Tooltip formatter={(value) => formatCurrency(value)} />

                <Bar
                  dataKey="amount"
                  fill="#800000"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Financial Statistics */}

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Average Daily Spending */}

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <p className="text-sm text-gray-500">
            Average Daily Spending
          </p>

          <p className="text-2xl font-bold text-gray-800 mt-3">
            {formatCurrency(averageDailySpending)}
          </p>

          <p className="text-sm text-gray-500 mt-2">
            Average per calendar day this month
          </p>
        </div>

        {/* Highest Spending Day */}

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <p className="text-sm text-gray-500">
            Highest Spending Day
          </p>

          {highestDay ? (
            <>
              <p className="text-2xl font-bold text-gray-800 mt-3">
                {formatCurrency(highestDay.amount)}
              </p>

              <p className="text-sm text-gray-500 mt-2">
                {highestDay.date}
              </p>
            </>
          ) : (
            <p className="text-gray-400 mt-3">
              No spending data available
            </p>
          )}
        </div>
      </section>

      {/* Daily Spending Trend */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Daily Spending Trend
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Spending across your latest 14 recorded days
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Displayed total
            </p>

            <p className="text-lg font-bold text-gray-800">
              {formatCurrency(dailyTotal)}
            </p>
          </div>
        </div>

        {dailyData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-gray-400">
            No spending data available
          </div>
        ) : (
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="date" />

                <YAxis />

                <Tooltip formatter={(value) => formatCurrency(value)} />

                <Bar
                  dataKey="amount"
                  fill="#800000"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Monthly Spending Trend */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Monthly Spending Trend
            </h2>

            <p className="text-sm text-gray-500 mt-1">
              Monthly expense comparison for the latest 6 recorded months
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Displayed total
            </p>

            <p className="text-lg font-bold text-gray-800">
              {formatCurrency(monthlyTotal)}
            </p>
          </div>
        </div>

        {monthlyData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-gray-400">
            No spending data available
          </div>
        ) : (
          <div className="w-full h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="month" />

                <YAxis />

                <Tooltip formatter={(value) => formatCurrency(value)} />

                <Bar
                  dataKey="amount"
                  fill="#B86200"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}