import { useMemo } from "react";
import {
  Lightbulb,
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarDays,
  AlertCircle,
} from "lucide-react";

const MAX_AMOUNT = 1_000_000_000;
const MAX_CATEGORY_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 200;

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

  const value = String(date);

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return isValidDateKey(value) ? value : "";
  }

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) return "";

  const result = `${d.getFullYear()}-${String(
    d.getMonth() + 1
  ).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  return isValidDateKey(result) ? result : "";
};

const isValidAmount = (value) => {
  const amount = Number(value);

  return (
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= MAX_AMOUNT
  );
};

const normalizeCategory = (value) => {
  let category = value;

  if (category && typeof category === "object") {
    category = category.name;
  }

  if (typeof category !== "string") {
    return "Uncategorized";
  }

  const normalized = category.trim();

  return normalized
    ? normalized.slice(0, MAX_CATEGORY_LENGTH)
    : "Uncategorized";
};

const normalizeDescription = (value) => {
  if (typeof value !== "string") return "";

  return value.trim().slice(0, MAX_DESCRIPTION_LENGTH);
};

const normalizeExpenses = (expenses) => {
  if (!Array.isArray(expenses)) return [];

  return expenses.reduce((normalized, expense) => {
    if (!expense || typeof expense !== "object") {
      return normalized;
    }

    const dateKey = getDateKey(expense.date);

    if (!dateKey || !isValidAmount(expense.amount)) {
      return normalized;
    }

    normalized.push({
      dateKey,
      monthKey: dateKey.slice(0, 7),
      amount: Number(expense.amount),
      category: normalizeCategory(expense.category),
      description: normalizeDescription(
        expense.description || expense.title
      ),
    });

    return normalized;
  }, []);
};

export default function FinancialInsights({ expenses = [] }) {
  const insights = useMemo(() => {
    const now = new Date();

    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    const previousDate = new Date(
      now.getFullYear(),
      now.getMonth() - 1,
      1
    );

    const previousMonth = `${previousDate.getFullYear()}-${String(
      previousDate.getMonth() + 1
    ).padStart(2, "0")}`;

    const safeExpenses = normalizeExpenses(expenses);

    let currentMonthTotal = 0;
    let previousMonthTotal = 0;
    let currentMonthTransactions = 0;

    const categoryTotals = Object.create(null);
    const currentMonthCategories = Object.create(null);
    const dailyTotals = Object.create(null);

    let largestExpense = null;

    safeExpenses.forEach((expense) => {
      const { dateKey, monthKey, amount, category, description } =
        expense;

      categoryTotals[category] =
        (categoryTotals[category] || 0) + amount;

      dailyTotals[dateKey] =
        (dailyTotals[dateKey] || 0) + amount;

      if (monthKey === currentMonth) {
        currentMonthTotal += amount;
        currentMonthTransactions += 1;

        currentMonthCategories[category] =
          (currentMonthCategories[category] || 0) + amount;
      }

      if (monthKey === previousMonth) {
        previousMonthTotal += amount;
      }

      if (!largestExpense || amount > largestExpense.amount) {
        largestExpense = {
          amount,
          category,
          date: dateKey,
          description,
        };
      }
    });

    const categories = Object.entries(categoryTotals).sort(
      ([, a], [, b]) => b - a
    );

    const topCategory = categories[0] || null;

    const currentMonthAverage =
      currentMonthTotal / Math.max(now.getDate(), 1);

    const monthDifference =
      currentMonthTotal - previousMonthTotal;

    let percentageChange = 0;

    if (previousMonthTotal > 0) {
      percentageChange =
        (monthDifference / previousMonthTotal) * 100;
    } else if (currentMonthTotal > 0) {
      percentageChange = 100;
    }

    const highestDay = Object.entries(dailyTotals).sort(
      ([, a], [, b]) => b - a
    )[0];

    const observations = [];

    // Monthly comparison
    if (previousMonthTotal > 0 || currentMonthTotal > 0) {
      if (previousMonthTotal === 0) {
        observations.push({
          type: "info",
          title: "New spending activity",
          description: `You have recorded ${formatCurrency(
            currentMonthTotal
          )} this month. There is no previous-month spending to compare.`,
        });
      } else if (monthDifference > 0) {
        observations.push({
          type: "warning",
          title: "Spending has increased",
          description: `Your spending is ${formatCurrency(
            monthDifference
          )} higher than last month (${percentageChange.toFixed(
            1
          )}% increase).`,
        });
      } else if (monthDifference < 0) {
        observations.push({
          type: "success",
          title: "Spending has decreased",
          description: `You spent ${formatCurrency(
            Math.abs(monthDifference)
          )} less than last month (${Math.abs(
            percentageChange
          ).toFixed(1)}% decrease).`,
        });
      } else {
        observations.push({
          type: "info",
          title: "Spending is unchanged",
          description:
            "Your recorded spending matches the previous month.",
        });
      }
    }

    // Current month category insight
    const currentCategories = Object.entries(
      currentMonthCategories
    ).sort(([, a], [, b]) => b - a);

    if (currentCategories.length > 0 && currentMonthTotal > 0) {
      const [categoryName, categoryAmount] = currentCategories[0];

      const categoryPercentage = Math.min(
        Math.max((categoryAmount / currentMonthTotal) * 100, 0),
        100
      );

      observations.push({
        type: "info",
        title: "Largest monthly category",
        description: `${categoryName} is your largest spending category this month, accounting for ${categoryPercentage.toFixed(
          1
        )}% (${formatCurrency(categoryAmount)}).`,
      });
    }

    // Average daily spending
    if (currentMonthTotal > 0) {
      observations.push({
        type: "info",
        title: "Daily spending average",
        description: `Your average spending per calendar day this month is ${formatCurrency(
          currentMonthAverage
        )}.`,
      });
    }

    // Highest spending day
    if (highestDay) {
      const [date, amount] = highestDay;

      const [year, month, day] = date.split("-").map(Number);

      const formattedDate = new Date(
        year,
        month - 1,
        day
      ).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });

      observations.push({
        type: "info",
        title: "Highest recorded spending day",
        description: `${formattedDate} recorded the highest daily spending of ${formatCurrency(
          amount
        )}.`,
      });
    }

    // Largest transaction
    if (largestExpense) {
      observations.push({
        type: "info",
        title: "Largest individual expense",
        description: `${formatCurrency(
          largestExpense.amount
        )} was your largest individual expense in ${
          largestExpense.category
        }${
          largestExpense.description
            ? ` (${largestExpense.description})`
            : ""
        }.`,
      });
    }

    return {
      observations,
      currentMonthTotal,
      previousMonthTotal,
      currentMonthTransactions,
      currentMonthAverage,
      monthDifference,
      percentageChange,
      largestExpense,
      topCategory,
    };
  }, [expenses]);

  const {
    observations,
    currentMonthTotal,
    previousMonthTotal,
    currentMonthTransactions,
    monthDifference,
    percentageChange,
  } = insights;

  const getIcon = (type) => {
    if (type === "warning") return AlertCircle;
    if (type === "success") return TrendingDown;

    return Lightbulb;
  };

  const getStyles = (type) => {
    if (type === "warning") {
      return "border-orange-200 bg-orange-50";
    }

    if (type === "success") {
      return "border-green-200 bg-green-50";
    }

    return "border-gray-200 bg-gray-50";
  };

  const getIconColor = (type) => {
    if (type === "warning") return "text-orange-600";
    if (type === "success") return "text-green-600";

    return "text-[#800000]";
  };

  return (
    <div className="space-y-6">
      {/* Overview */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#800000]/10 flex items-center justify-center">
            <Lightbulb className="text-[#800000]" size={22} />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-800">
              Financial Insights
            </h2>

            <p className="text-sm text-gray-500">
              Automated observations from your expense records
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="border border-gray-200 rounded-xl p-5">
            <Wallet className="text-[#800000]" size={20} />

            <p className="text-sm text-gray-500 mt-3">
              Current Month Spending
            </p>

            <p className="text-xl font-bold text-gray-800 mt-2">
              {formatCurrency(currentMonthTotal)}
            </p>
          </div>

          <div className="border border-gray-200 rounded-xl p-5">
            <CalendarDays className="text-[#800000]" size={20} />

            <p className="text-sm text-gray-500 mt-3">
              Transactions This Month
            </p>

            <p className="text-xl font-bold text-gray-800 mt-2">
              {currentMonthTransactions}
            </p>
          </div>

          <div className="border border-gray-200 rounded-xl p-5">
            {monthDifference > 0 ? (
              <TrendingUp className="text-red-600" size={20} />
            ) : (
              <TrendingDown className="text-green-600" size={20} />
            )}

            <p className="text-sm text-gray-500 mt-3">
              Month-over-Month Change
            </p>

            <p
              className={`text-xl font-bold mt-2 ${
                monthDifference > 0
                  ? "text-red-600"
                  : monthDifference < 0
                  ? "text-green-600"
                  : "text-gray-800"
              }`}
            >
              {previousMonthTotal === 0
                ? currentMonthTotal > 0
                  ? "New activity"
                  : "₹0"
                : `${percentageChange > 0 ? "+" : ""}${percentageChange.toFixed(
                    1
                  )}%`}
            </p>
          </div>
        </div>
      </section>

      {/* Observations */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-5">
          Spending Observations
        </h2>

        {observations.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-gray-400">
            Add expenses to generate financial insights
          </div>
        ) : (
          <div className="space-y-4">
            {observations.map((observation, index) => {
              const Icon = getIcon(observation.type);

              return (
                <div
                  key={`${observation.title}-${index}`}
                  className={`border rounded-xl p-5 ${getStyles(
                    observation.type
                  )}`}
                >
                  <div className="flex items-start gap-3">
                    <Icon
                      size={21}
                      className={`${getIconColor(
                        observation.type
                      )} shrink-0 mt-0.5`}
                    />

                    <div>
                      <h3 className="font-semibold text-gray-800">
                        {observation.title}
                      </h3>

                      <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                        {observation.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}