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
const MAX_CATEGORY_LENGTH = 100;

const formatCurrency = (amount) => {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "₹0";

  return `₹${value.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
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

  if (!normalized) {
    return "Uncategorized";
  }

  return normalized.slice(0, MAX_CATEGORY_LENGTH);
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

    return isValidAmount(expense.amount);
  });
};

export default function CategoryInsights({ expenses = [] }) {
  const insights = useMemo(() => {
    const grouped = Object.create(null);

    const safeExpenses = normalizeExpenses(expenses);

    safeExpenses.forEach((expense) => {
      const categoryName = normalizeCategory(expense.category);
      const amount = Number(expense.amount);

      if (!isValidAmount(amount)) return;

      grouped[categoryName] =
        (grouped[categoryName] || 0) + amount;
    });

    const categoryData = Object.entries(grouped)
      .map(([category, amount]) => ({
        category,
        amount: Number.isFinite(amount) ? amount : 0,
      }))
      .filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    const totalSpending = categoryData.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const highestCategory = categoryData[0] || null;

    const calculatePercentage = (amount) => {
      if (
        !Number.isFinite(amount) ||
        !Number.isFinite(totalSpending) ||
        totalSpending <= 0
      ) {
        return 0;
      }

      const percentage = (amount / totalSpending) * 100;

      return Number.isFinite(percentage)
        ? Math.min(Math.max(percentage, 0), 100)
        : 0;
    };

    const topThree = categoryData.slice(0, 3).map((item) => ({
      ...item,
      percentage: calculatePercentage(item.amount),
    }));

    const chartData = categoryData.slice(0, 8).map((item) => ({
      ...item,
      percentage: calculatePercentage(item.amount),
    }));

    const topThreeTotal = topThree.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    const topThreePercentage = calculatePercentage(topThreeTotal);

    const highestCategoryPercentage = highestCategory
      ? calculatePercentage(highestCategory.amount)
      : 0;

    return {
      categoryData,
      totalSpending,
      highestCategory,
      topThree,
      chartData,
      topThreePercentage,
      highestCategoryPercentage,
    };
  }, [expenses]);

  const {
    categoryData,
    totalSpending,
    highestCategory,
    topThree,
    chartData,
    topThreePercentage,
    highestCategoryPercentage,
  } = insights;

  return (
    <div className="space-y-6">
      {/* Category Summary */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-800">
            Category Spending Insights
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Understand how your expenses are distributed across categories
          </p>
        </div>

        {categoryData.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-gray-400">
            No category spending data available
          </div>
        ) : (
          <>
            {/* Highest Category */}

            <div className="rounded-xl bg-gray-50 border border-gray-200 p-5 mb-6">
              <p className="text-sm text-gray-500">
                Highest Spending Category
              </p>

              <p className="text-2xl font-bold text-gray-800 mt-2 break-words">
                {highestCategory.category}
              </p>

              <p className="text-xl font-semibold text-red-600 mt-2">
                {formatCurrency(highestCategory.amount)}
              </p>

              <p className="text-sm text-gray-500 mt-2">
                {highestCategoryPercentage.toFixed(1)}% of your recorded spending
              </p>
            </div>

            {/* Top Three Categories */}

            <div className="mb-6">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">
                Top Spending Categories
              </h3>

              <div className="space-y-4">
                {topThree.map((item, index) => (
                  <div key={item.category}>
                    <div className="flex justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium text-gray-700 break-words">
                          {index + 1}. {item.category}
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold text-gray-800">
                          {formatCurrency(item.amount)}
                        </p>

                        <p className="text-xs text-gray-500">
                          {item.percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#800000] transition-all duration-500"
                        style={{
                          width: `${item.percentage}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Spending Insight */}

            <div className="rounded-xl border border-gray-200 p-5">
              <h3 className="text-sm font-semibold text-gray-800 mb-2">
                Spending Observation
              </h3>

              <p className="text-sm text-gray-600 leading-relaxed">
                {highestCategory.category} accounts for{" "}
                <span className="font-semibold text-gray-800">
                  {highestCategoryPercentage.toFixed(1)}%
                </span>{" "}
                of your recorded spending.{" "}
                {topThree.length > 1
                  ? `Your top ${topThree.length} categories together account for ${topThreePercentage.toFixed(1)}% of your total expenses.`
                  : "Add more expenses to see a broader category comparison."}
              </p>
            </div>
          </>
        )}
      </section>

      {/* Category Chart */}

      <section className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-gray-800">
            Category Distribution
          </h2>

          <p className="text-sm text-gray-500 mt-1">
            Top 8 categories by spending amount
          </p>
        </div>

        {chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-gray-400">
            No spending data available
          </div>
        ) : (
          <div className="w-full h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{
                  top: 10,
                  right: 20,
                  left: 10,
                  bottom: 10,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" />

                <XAxis
                  dataKey="category"
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={70}
                />

                <YAxis />

                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                />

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