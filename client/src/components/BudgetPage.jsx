import { useCallback, useEffect, useRef, useState } from "react";
import {
    getBudget,
    saveBudget,
    getBudgetProgress,
} from "../services/budgetService";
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

const CATEGORIES = [
    "Food",
    "Shopping",
    "Travel",
    "Bills",
    "Entertainment",
    "Health",
    "Education",
    "Others",
];

const MAX_AMOUNT = 1_000_000_000;

const formatCurrency = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 2,
    })}`;

const safeNumber = (value, fallback = 0) => {
    const number = Number(value);

    return Number.isFinite(number) ? number : fallback;
};

const getCurrentMonth = () => {
    const date = new Date();

    return `${date.getFullYear()}-${String(
        date.getMonth() + 1
    ).padStart(2, "0")}`;
};

const isValidMonth = (month) =>
    typeof month === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

const getMonthLabel = (month) => {
    if (!isValidMonth(month)) return "";

    const [year, monthNumber] = month.split("-");

    return new Date(Number(year), Number(monthNumber) - 1).toLocaleString(
        "en-IN",
        {
            month: "long",
            year: "numeric",
        }
    );
};

const normalizeBudgetResponse = (data) => {
    if (!data || typeof data !== "object") {
        return {
            totalBudget: 0,
            categoryBudgets: [],
        };
    }

    return {
        totalBudget: safeNumber(data.totalBudget),
        categoryBudgets: Array.isArray(data.categoryBudgets)
            ? data.categoryBudgets.filter(
                (item) =>
                    item &&
                    typeof item === "object" &&
                    typeof item.category === "string" &&
                    Number.isFinite(Number(item.limit)) &&
                    Number(item.limit) >= 0 &&
                    Number(item.limit) <= MAX_AMOUNT
            )
            : [],
    };
};

const normalizeProgress = (data) => {
    if (!data || typeof data !== "object") {
        return null;
    }

    const categoryProgress = Array.isArray(data.categoryProgress)
        ? data.categoryProgress
            .filter(
                (item) =>
                    item &&
                    typeof item.category === "string"
            )
            .map((item) => {
                const limit = safeNumber(item.limit);
                const spent = safeNumber(item.spent);
                const remaining = safeNumber(
                    item.remaining,
                    limit - spent
                );

                return {
                    category: item.category.slice(0, 100),
                    limit,
                    spent,
                    remaining,
                    percentage: safeNumber(item.percentage),
                    exceeded: Boolean(item.exceeded),
                };
            })
        : [];

    const spendingByCategory =
        data.spendingByCategory &&
        typeof data.spendingByCategory === "object" &&
        !Array.isArray(data.spendingByCategory)
            ? Object.entries(data.spendingByCategory).reduce(
                (result, [category, spent]) => {
                    const amount = Number(spent);

                    if (
                        typeof category === "string" &&
                        Number.isFinite(amount) &&
                        amount >= 0 &&
                        amount <= MAX_AMOUNT
                    ) {
                        result[category.slice(0, 100)] = amount;
                    }

                    return result;
                },
                Object.create(null)
            )
            : Object.create(null);

    const totalBudget = safeNumber(data.totalBudget);
    const totalSpent = safeNumber(data.totalSpent);
    const remaining = safeNumber(
        data.remaining,
        totalBudget - totalSpent
    );

    return {
        totalBudget,
        totalSpent,
        remaining,
        percentage: safeNumber(data.percentage),
        categoryProgress,
        spendingByCategory,
    };
};

const getProgressColor = (percent, isExceeded) => {
    if (isExceeded || percent >= 100) return "bg-red-500";
    if (percent >= 80) return "bg-amber-500";
    return "bg-indigo-600";
};

export default function BudgetPage() {
    const [month, setMonth] = useState(getCurrentMonth());

    const [totalBudget, setTotalBudget] = useState("");
    const [categoryBudgets, setCategoryBudgets] = useState({});

    const [progress, setProgress] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const requestIdRef = useRef(0);
    const mountedRef = useRef(false);
    const savingRef = useRef(false);

    // Load budget and progress for the selected month.
    const loadBudget = useCallback(async (selectedMonth) => {
        if (!isValidMonth(selectedMonth)) {
            setError("Invalid month selected.");
            setProgress(null);
            setLoading(false);
            return;
        }

        const requestId = ++requestIdRef.current;

        setLoading(true);
        setError("");
        setMessage("");

        try {
            const [budgetData, progressData] = await Promise.all([
                getBudget(selectedMonth),
                getBudgetProgress(selectedMonth),
            ]);

            if (
                !mountedRef.current ||
                requestId !== requestIdRef.current
            ) {
                return;
            }

            const normalizedBudget = normalizeBudgetResponse(budgetData);
            const normalizedProgress = normalizeProgress(progressData);

            setTotalBudget(normalizedBudget.totalBudget);

            const categoryMap = Object.create(null);

            CATEGORIES.forEach((category) => {
                categoryMap[category] = "";
            });

            normalizedBudget.categoryBudgets.forEach((item) => {
                const category =
                    item.category === "Other"
                        ? "Others"
                        : item.category;

                if (CATEGORIES.includes(category)) {
                    categoryMap[category] = item.limit;
                }
            });

            setCategoryBudgets(categoryMap);
            setProgress(normalizedProgress);
        } catch (err) {
            if (
                !mountedRef.current ||
                requestId !== requestIdRef.current
            ) {
                return;
            }

            console.error("Budget loading error:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to load budget. Please check the backend server."
            );

            setProgress(null);
            setTotalBudget("");
            setCategoryBudgets({});
        } finally {
            if (
                mountedRef.current &&
                requestId === requestIdRef.current
            ) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;

        loadBudget(month);

        return () => {
            mountedRef.current = false;
            requestIdRef.current += 1;
        };
    }, [month, loadBudget]);

    // Update category budget value.
    const handleCategoryChange = (category, value) => {
        setCategoryBudgets((prev) => ({
            ...prev,
            [category]: value,
        }));
    };

    // Save budget.
    const handleSave = async (e) => {
        e.preventDefault();

        if (savingRef.current) return;

        setError("");
        setMessage("");

        if (!isValidMonth(month)) {
            setError("Select a valid budget month.");
            return;
        }

        const overallBudget = Number(totalBudget);

        if (
            totalBudget === "" ||
            !Number.isFinite(overallBudget) ||
            overallBudget < 0 ||
            overallBudget > MAX_AMOUNT
        ) {
            setError(
                "Enter a valid overall monthly budget between 0 and 1,000,000,000."
            );
            return;
        }

        const categoryData = CATEGORIES
            .filter(
                (category) =>
                    categoryBudgets[category] !== "" &&
                    categoryBudgets[category] !== undefined &&
                    categoryBudgets[category] !== null
            )
            .map((category) => ({
                category,
                limit: Number(categoryBudgets[category]),
            }));

        const invalidCategory = categoryData.some(
            (item) =>
                !Number.isFinite(item.limit) ||
                item.limit < 0 ||
                item.limit > MAX_AMOUNT
        );

        if (invalidCategory) {
            setError(
                "Category budgets must be valid non-negative numbers not exceeding 1,000,000,000."
            );
            return;
        }

        savingRef.current = true;
        setSaving(true);

        try {
            const response = await saveBudget({
                month,
                totalBudget: overallBudget,
                categoryBudgets: categoryData,
            });

            if (response?.success === false) {
                throw new Error(
                    response.message || "Unable to save budget."
                );
            }

            await loadBudget(month);

            if (mountedRef.current) {
                setMessage("Budget saved successfully.");
            }
        } catch (err) {
            console.error("Budget save error:", err);

            if (mountedRef.current) {
                setError(
                    err.response?.data?.message ||
                    err.message ||
                    "Unable to save budget."
                );
            }
        } finally {
            savingRef.current = false;

            if (mountedRef.current) {
                setSaving(false);
            }
        }
    };

    const percentage = Math.min(
        Math.max(safeNumber(progress?.percentage), 0),
        100
    );

    const exceeded =
        safeNumber(progress?.totalSpent) >
        safeNumber(progress?.totalBudget);

    const budgetWarning =
        safeNumber(progress?.percentage) >= 80 &&
        safeNumber(progress?.percentage) < 100 &&
        safeNumber(progress?.totalBudget) > 0;

    const unbudgetedCategories = Object.entries(
        progress?.spendingByCategory || {}
    )
        .filter(([category, spent]) => {
            const hasBudget = (progress?.categoryProgress || []).some(
                (item) => item.category === category
            );

            return !hasBudget && safeNumber(spent) > 0;
        })
        .map(([category, spent]) => ({
            category,
            spent: safeNumber(spent),
        }));

    const budgetComparisonData = (
        progress?.categoryProgress || []
    ).map((item) => ({
        category: item.category,
        budget: safeNumber(item.limit),
        spent: safeNumber(item.spent),
    }));

    const budgetCritical =
        safeNumber(progress?.percentage) >= 100 &&
        safeNumber(progress?.totalBudget) > 0;

    return (
        <div className="space-y-6">
            {/* Page Header */}

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">
                        Budget Management
                    </h1>

                    <p className="text-sm text-gray-500 mt-1">
                        Plan your monthly spending and monitor your expenses.
                    </p>
                </div>

                <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="border border-gray-200 rounded-xl px-4 py-3 bg-white text-gray-700 outline-none focus:ring-2 focus:ring-indigo-500"
                />
            </div>

            {/* Status Messages */}

            {error && (
                <div
                    role="alert"
                    className="p-4 rounded-xl bg-red-50 text-red-700 border border-red-200"
                >
                    {error}
                </div>
            )}

            {message && (
                <div
                    role="status"
                    className="p-4 rounded-xl bg-green-50 text-green-700 border border-green-200"
                >
                    {message}
                </div>
            )}

            {loading ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-gray-200">
                    <p className="text-gray-500">
                        Loading budget data...
                    </p>
                </div>
            ) : (
                <>
                    {/* Budget Summary Cards */}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                            <p className="text-sm text-gray-500">
                                Monthly Budget
                            </p>

                            <h2 className="text-2xl font-bold text-gray-800 mt-3">
                                {formatCurrency(progress?.totalBudget)}
                            </h2>
                        </div>

                        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                            <p className="text-sm text-gray-500">
                                Total Spent
                            </p>

                            <h2 className="text-2xl font-bold text-red-600 mt-3">
                                {formatCurrency(progress?.totalSpent)}
                            </h2>
                        </div>

                        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                            <p className="text-sm text-gray-500">
                                Remaining Budget
                            </p>

                            <h2
                                className={`text-2xl font-bold mt-3 ${
                                    safeNumber(progress?.remaining) < 0
                                        ? "text-red-600"
                                        : "text-green-600"
                                }`}
                            >
                                {formatCurrency(progress?.remaining)}
                            </h2>
                        </div>
                    </div>

                    {/* Budget Alert System */}

                    {budgetCritical && (
                        <div className="p-4 rounded-xl border border-red-200 bg-red-50">
                            <div className="flex items-start gap-3">
                                <div className="text-red-600 text-xl">
                                    !
                                </div>

                                <div>
                                    <h3 className="font-semibold text-red-700">
                                        Budget limit reached or exceeded
                                    </h3>

                                    <p className="text-sm text-red-600 mt-1">
                                        You have spent{" "}
                                        {safeNumber(progress?.percentage).toFixed(1)}%
                                        of your monthly budget.
                                        {safeNumber(progress?.remaining) < 0
                                            ? ` You exceeded your limit by ${formatCurrency(
                                                Math.abs(
                                                    safeNumber(progress.remaining)
                                                )
                                            )}.`
                                            : " Your entire budget has been used."}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {budgetWarning && (
                        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50">
                            <div className="flex items-start gap-3">
                                <div className="text-amber-600 text-xl">
                                    !
                                </div>

                                <div>
                                    <h3 className="font-semibold text-amber-700">
                                        Budget warning
                                    </h3>

                                    <p className="text-sm text-amber-700 mt-1">
                                        You have used{" "}
                                        {safeNumber(progress?.percentage).toFixed(1)}%
                                        of your monthly budget. Consider limiting further spending.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Overall Budget Progress */}

                    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="flex justify-between items-start gap-4 mb-4">
                            <div>
                                <h2 className="font-semibold text-gray-800">
                                    Overall Budget Progress
                                </h2>

                                <p className="text-sm text-gray-500 mt-1">
                                    {getMonthLabel(month)}
                                </p>
                            </div>

                            <span
                                className={`font-semibold ${
                                    exceeded
                                        ? "text-red-600"
                                        : "text-gray-700"
                                }`}
                            >
                                {safeNumber(progress?.percentage).toFixed(1)}%
                            </span>
                        </div>

                        <div className="w-full h-3 rounded-full bg-gray-100 overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${getProgressColor(
                                    percentage,
                                    exceeded
                                )}`}
                                style={{
                                    width: `${percentage}%`,
                                }}
                            />
                        </div>

                        <div className="flex justify-between mt-3 text-sm text-gray-500">
                            <span>
                                {formatCurrency(progress?.totalSpent)}
                            </span>

                            <span>
                                {formatCurrency(progress?.totalBudget)}
                            </span>
                        </div>

                        {exceeded && (
                            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
                                You have exceeded your monthly budget by{" "}
                                {formatCurrency(
                                    Math.abs(
                                        safeNumber(progress?.remaining)
                                    )
                                )}
                                .
                            </div>
                        )}

                        {!exceeded &&
                            safeNumber(progress?.percentage) >= 80 &&
                            safeNumber(progress?.totalBudget) > 0 && (
                                <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-sm">
                                    You have used at least 80% of your monthly budget.
                                </div>
                            )}
                    </div>

                    {/* Unbudgeted Spending */}

                    {unbudgetedCategories.length > 0 && (
                        <section className="bg-white border border-amber-200 rounded-2xl p-6 shadow-sm">
                            <div className="mb-5">
                                <h2 className="text-lg font-semibold text-gray-800">
                                    Unbudgeted Spending
                                </h2>

                                <p className="text-sm text-gray-500 mt-1">
                                    Expenses recorded in categories without a configured budget.
                                </p>
                            </div>

                            <div className="space-y-3">
                                {unbudgetedCategories.map((item) => (
                                    <div
                                        key={item.category}
                                        className="flex justify-between items-center gap-4 p-4 rounded-xl bg-amber-50 border border-amber-100"
                                    >
                                        <div>
                                            <p className="font-medium text-gray-800">
                                                {item.category}
                                            </p>

                                            <p className="text-xs text-amber-700 mt-1">
                                                No category budget configured
                                            </p>
                                        </div>

                                        <p className="font-semibold text-amber-700">
                                            {formatCurrency(item.spent)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Budget vs Actual Chart */}

                    <section className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="mb-6">
                            <h2 className="text-lg font-semibold text-gray-800">
                                Budget vs Actual
                            </h2>

                            <p className="text-sm text-gray-500 mt-1">
                                Compare category spending against your planned limits.
                            </p>
                        </div>

                        {budgetComparisonData.length === 0 ? (
                            <div className="h-64 flex items-center justify-center text-gray-400">
                                Configure category budgets to view comparison.
                            </div>
                        ) : (
                            <div className="w-full h-80">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={budgetComparisonData}
                                        margin={{
                                            top: 10,
                                            right: 20,
                                            left: 10,
                                            bottom: 10,
                                        }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" />

                                        <XAxis dataKey="category" />

                                        <YAxis />

                                        <Tooltip
                                            formatter={(value) =>
                                                formatCurrency(value)
                                            }
                                        />

                                        <Legend />

                                        <Bar
                                            dataKey="budget"
                                            name="Budget"
                                            fill="#6366F1"
                                            radius={[5, 5, 0, 0]}
                                        />

                                        <Bar
                                            dataKey="spent"
                                            name="Actual Spent"
                                            fill="#B86200"
                                            radius={[5, 5, 0, 0]}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </section>

                    {/* Category Progress */}

                    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-gray-800 mb-5">
                            Category Budget Progress
                        </h2>

                        {progress?.categoryProgress?.length > 0 ? (
                            <div className="space-y-6">
                                {progress.categoryProgress.map((item) => {
                                    const categoryPercentage = Math.min(
                                        Math.max(
                                            safeNumber(item.percentage),
                                            0
                                        ),
                                        100
                                    );

                                    return (
                                        <div key={item.category}>
                                            <div className="flex flex-wrap justify-between gap-3 mb-2">
                                                <div>
                                                    <p className="font-medium text-gray-800">
                                                        {item.category}
                                                    </p>

                                                    <p className="text-sm text-gray-500">
                                                        {formatCurrency(item.spent)} spent of{" "}
                                                        {formatCurrency(item.limit)}
                                                    </p>
                                                </div>

                                                <div className="text-right">
                                                    <p
                                                        className={`font-semibold ${
                                                            item.exceeded
                                                                ? "text-red-600"
                                                                : "text-gray-700"
                                                        }`}
                                                    >
                                                        {safeNumber(item.percentage).toFixed(1)}%
                                                    </p>

                                                    <p
                                                        className={`text-sm ${
                                                            item.remaining < 0
                                                                ? "text-red-600"
                                                                : "text-green-600"
                                                        }`}
                                                    >
                                                        {item.remaining < 0
                                                            ? `${formatCurrency(
                                                                Math.abs(
                                                                    safeNumber(item.remaining)
                                                                )
                                                            )} over`
                                                            : `${formatCurrency(
                                                                item.remaining
                                                            )} left`}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${getProgressColor(
                                                        categoryPercentage,
                                                        item.exceeded
                                                    )}`}
                                                    style={{
                                                        width: `${categoryPercentage}%`,
                                                    }}
                                                />
                                            </div>

                                            {item.exceeded && (
                                                <p className="text-xs text-red-600 mt-2">
                                                    Budget exceeded for {item.category}.
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="text-gray-500 text-sm">
                                No category budgets configured for this month.
                            </p>
                        )}
                    </div>

                    {/* Budget Configuration Form */}

                    <form
                        onSubmit={handleSave}
                        className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm"
                    >
                        <div className="mb-6">
                            <h2 className="text-lg font-semibold text-gray-800">
                                Configure Budget
                            </h2>

                            <p className="text-sm text-gray-500 mt-1">
                                Set an overall limit and optional category limits.
                            </p>
                        </div>

                        {/* Overall Budget */}

                        <div className="mb-6">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Overall Monthly Budget (₹)
                            </label>

                            <input
                                type="number"
                                min="0"
                                max={MAX_AMOUNT}
                                step="0.01"
                                value={totalBudget}
                                onChange={(e) =>
                                    setTotalBudget(e.target.value)
                                }
                                placeholder="Enter monthly budget"
                                className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500"
                                required
                            />
                        </div>

                        {/* Category Budgets */}

                        <h3 className="font-medium text-gray-800 mb-4">
                            Category Limits
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {CATEGORIES.map((category) => (
                                <div key={category}>
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        {category} (₹)
                                    </label>

                                    <input
                                        type="number"
                                        min="0"
                                        max={MAX_AMOUNT}
                                        step="0.01"
                                        value={
                                            categoryBudgets[category] ?? ""
                                        }
                                        onChange={(e) =>
                                            handleCategoryChange(
                                                category,
                                                e.target.value
                                            )
                                        }
                                        placeholder={`Budget for ${category}`}
                                        className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            ))}
                        </div>

                        {/* Save */}

                        <div className="flex justify-end mt-6">
                            <button
                                type="submit"
                                disabled={saving || loading}
                                className="px-6 py-3 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                            >
                                {saving ? "Saving..." : "Save Budget"}
                            </button>
                        </div>
                    </form>
                </>
            )}
        </div>
    );
}