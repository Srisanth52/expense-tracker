
import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  TrendingUp,
  ReceiptText,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  LoaderCircle,
  ArrowUpRight,
  ArrowDownLeft,
} from "lucide-react";

const API_URL = "http://localhost:5000/api/income";

const INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Internship",
  "Business",
  "Investments",
  "Gift",
  "Other",
];

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const dateKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
};

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const today = () => dateKey(new Date());

const emptyForm = {
  amount: "",
  category: "Salary",
  date: today(),
  description: "",
  source: "",
};

const validateId = (id) => {
  if (!/^[a-fA-F0-9]{24}$/.test(String(id))) {
    throw new Error("Invalid income record ID.");
  }
};

async function apiRequest(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.errors?.join(", ") ||
          data.message ||
          "Income request failed"
      );
    }

    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }

    if (error instanceof TypeError) {
      throw new Error("Unable to connect to the server.");
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function IncomePage() {
  const [incomes, setIncomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const loadIncomes = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(API_URL);
      setIncomes(response.data || []);
    } catch (err) {
      setError(err.message || "Unable to load income records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncomes();
  }, []);

  const filteredIncomes = useMemo(() => {
    const term = search.toLowerCase().trim();

    return incomes.filter((income) => {
      const categoryMatches =
        categoryFilter === "all" ||
        income.category === categoryFilter;

      const searchMatches =
        !term ||
        (income.category || "").toLowerCase().includes(term) ||
        (income.description || "").toLowerCase().includes(term) ||
        (income.source || "").toLowerCase().includes(term);

      return categoryMatches && searchMatches;
    });
  }, [incomes, search, categoryFilter]);

  const totalIncome = filteredIncomes.reduce(
    (total, income) => total + Number(income.amount || 0),
    0
  );

  const incomeCount = filteredIncomes.length;

  const averageIncome =
    incomeCount > 0 ? totalIncome / incomeCount : 0;

  const categorySummary = useMemo(() => {
    const totals = {};

    filteredIncomes.forEach((income) => {
      totals[income.category] =
        (totals[income.category] || 0) + Number(income.amount || 0);
    });

    return Object.entries(totals)
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);
  }, [filteredIncomes]);

  const openAddModal = () => {
    setEditingIncome(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (income) => {
    setEditingIncome(income);

    setForm({
      amount: income.amount,
      category: income.category,
      date: dateKey(income.date),
      description: income.description || "",
      source: income.source || "",
    });

    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingIncome(null);
    setForm(emptyForm);
    setError("");
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saving) return;

    const amount = Number(form.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 1000000000
    ) {
      setError(
        "Amount must be greater than zero and within the allowed limit."
      );
      return;
    }

    if (!form.date) {
      setError("Please select an income date.");
      return;
    }

    if (editingIncome) {
      try {
        validateId(editingIncome._id);
      } catch (err) {
        setError(err.message);
        return;
      }
    }

    setSaving(true);
    setError("");

    const incomeData = {
      ...form,
      amount,
    };

    try {
      if (editingIncome) {
        await apiRequest(`${API_URL}/${editingIncome._id}`, {
          method: "PUT",
          body: JSON.stringify(incomeData),
        });
      } else {
        await apiRequest(API_URL, {
          method: "POST",
          body: JSON.stringify(incomeData),
        });
      }

      setModalOpen(false);
      setEditingIncome(null);
      setForm(emptyForm);

      await loadIncomes();
    } catch (err) {
      setError(err.message || "Unable to save income.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (income) => {
    if (deletingId) return;

    const confirmed = window.confirm(
      `Delete this income record: ${
        income.description || income.category
      }?`
    );

    if (!confirmed) return;

    try {
      validateId(income._id);
    } catch (err) {
      setError(err.message);
      return;
    }

    setError("");
    setDeletingId(income._id);

    try {
      await apiRequest(`${API_URL}/${income._id}`, {
        method: "DELETE",
      });

      await loadIncomes();
    } catch (err) {
      setError(err.message || "Unable to delete income.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* Page introduction */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            Income Management
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Track your earnings, sources and income history.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus size={18} />
          Add income
        </button>
      </section>

      {/* Error */}
      {error && !modalOpen && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Summary */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <SummaryCard
          title="Total Income"
          value={formatCurrency(totalIncome)}
          icon={<Wallet size={20} />}
          color="indigo"
          subtitle="Based on current filters"
        />

        <SummaryCard
          title="Income Records"
          value={incomeCount}
          icon={<ReceiptText size={20} />}
          color="teal"
          subtitle="Total transactions"
        />

        <SummaryCard
          title="Average Income"
          value={formatCurrency(averageIncome)}
          icon={<TrendingUp size={20} />}
          color="amber"
          subtitle="Average per transaction"
        />
      </section>

      {/* Income category breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h3 className="text-lg font-semibold">Income by category</h3>
          <p className="mt-1 text-sm text-slate-400">
            Distribution of your recorded earnings
          </p>
        </div>

        {categorySummary.length === 0 ? (
          <EmptyState message="Add income records to view your category breakdown." />
        ) : (
          <div className="space-y-5">
            {categorySummary.map((item) => {
              const percentage =
                totalIncome > 0 ? (item.total / totalIncome) * 100 : 0;

              return (
                <div key={item.category}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-700">
                      {item.category}
                    </span>

                    <div className="text-right">
                      <span className="text-sm font-semibold text-slate-800">
                        {formatCurrency(item.total)}
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        {percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Filters */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-1 gap-4 border-b border-slate-100 p-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-500">
              Category
            </label>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400"
            >
              <option value="all">All categories</option>

              {INCOME_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-500">
              Search
            </label>

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search income, source or category..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>
        </div>

        {/* Transactions heading */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold">Income transactions</h3>
            <p className="mt-1 text-xs text-slate-400">
              Manage your income records
            </p>
          </div>
        </div>

        {/* Loading */}
        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <LoaderCircle className="animate-spin text-indigo-600" size={32} />
          </div>
        ) : filteredIncomes.length === 0 ? (
          <EmptyState
            message={
              search || categoryFilter !== "all"
                ? "No income records match your filters."
                : "No income records yet. Add your first income."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px]">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-4">Income</th>
                  <th className="px-5 py-4">Category</th>
                  <th className="px-5 py-4">Source</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4 text-right">Amount</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredIncomes.map((income) => (
                  <tr
                    key={income._id}
                    className="border-t border-slate-100 transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                          <ArrowDownLeft size={18} />
                        </div>

                        <div>
                          <p className="text-sm font-semibold">
                            {income.description || income.category}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Income
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
                        {income.category}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-500">
                      {income.source || "-"}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-500">
                      {formatDate(income.date)}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <span className="text-sm font-semibold text-emerald-600">
                        + {formatCurrency(income.amount)}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => openEditModal(income)}
                          disabled={Boolean(deletingId)}
                          title="Edit income"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          onClick={() => handleDelete(income)}
                          disabled={Boolean(deletingId)}
                          title="Delete income"
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deletingId === income._id ? (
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

        {/* Footer */}
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400">
              Showing {filteredIncomes.length} income record
              {filteredIncomes.length !== 1 ? "s" : ""}
            </p>

            <p className="text-sm font-semibold text-slate-700">
              Total: {formatCurrency(totalIncome)}
            </p>
          </div>
        </div>
      </section>

      {/* Add/Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  {editingIncome ? "Edit income" : "Add new income"}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Enter your earnings details
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Amount (₹)
                </label>

                <input
                  type="number"
                  name="amount"
                  min="0.01"
                  max="1000000000"
                  step="0.01"
                  value={form.amount}
                  onChange={handleFormChange}
                  placeholder="Enter amount"
                  required
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Category
                  </label>

                  <select
                    name="category"
                    value={form.category}
                    onChange={handleFormChange}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400"
                  >
                    {INCOME_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Date
                  </label>

                  <input
                    type="date"
                    name="date"
                    value={form.date}
                    onChange={handleFormChange}
                    required
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Income source
                </label>

                <input
                  type="text"
                  name="source"
                  value={form.source}
                  onChange={handleFormChange}
                  maxLength={100}
                  placeholder="e.g. Company, client, investment..."
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Description
                </label>

                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  maxLength={200}
                  rows={3}
                  placeholder="Add income details..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-400"
                />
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
                  className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving && (
                    <LoaderCircle size={17} className="animate-spin" />
                  )}
                  {editingIncome ? "Update income" : "Save income"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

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

        <div className={`rounded-xl p-3 ${styles[color]}`}>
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

export default IncomePage;
