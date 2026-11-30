import { useEffect, useState } from "react";
import {
  Repeat,
  Plus,
  Pencil,
  Trash2,
  Pause,
  Play,
  X,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

const API_URL = "http://localhost:5000/api/recurring-transactions";
const MAX_AMOUNT = 1_000_000_000;
const MAX_CATEGORY_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const REQUEST_TIMEOUT = 10000;

const initialForm = {
  type: "expense",
  amount: "",
  category: "",
  description: "",
  frequency: "monthly",
  startDate: new Date().toISOString().split("T")[0],
  endDate: "",
};

const VALID_TYPES = ["expense", "income"];
const VALID_FREQUENCIES = ["daily", "weekly", "monthly", "yearly"];

const isValidId = (id) => /^[a-fA-F0-9]{24}$/.test(String(id));

const getDateValue = (date) => {
  if (!date) return "";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "";

  return parsed.toISOString().split("T")[0];
};

const isValidDateString = (date) => {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

const apiRequest = async (url, options = {}) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  );

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    let result = {};

    try {
      result = await response.json();
    } catch {
      result = {};
    }

    if (!response.ok) {
      throw new Error(
        typeof result.message === "string"
          ? result.message
          : `Request failed (${response.status})`
      );
    }

    return result;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }

    if (error instanceof TypeError) {
      throw new Error(
        "Unable to connect to the server. Check your connection."
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
};

const RecurringTransactionsPage = () => {
  const [transactions, setTransactions] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [error, setError] = useState("");

  const fetchTransactions = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const result = await apiRequest(API_URL);

      if (!Array.isArray(result.data)) {
        throw new Error("Invalid recurring transactions response.");
      }

      setTransactions(result.data);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to load recurring transactions");
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();

    // Initial data loading only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const resetForm = () => {
    if (saving) return;

    setForm({
      ...initialForm,
      startDate: new Date().toISOString().split("T")[0],
    });

    setEditingId(null);
    setShowForm(false);
    setError("");
  };

  const validateForm = () => {
    const amount = Number(form.amount);
    const category = form.category.trim();
    const description = form.description.trim();

    if (!VALID_TYPES.includes(form.type)) {
      return "Invalid transaction type.";
    }

    if (
      !form.amount ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT
    ) {
      return "Enter a valid amount greater than zero and not exceeding ₹1,000,000,000.";
    }

    if (!category) {
      return "Category is required.";
    }

    if (category.length > MAX_CATEGORY_LENGTH) {
      return `Category cannot exceed ${MAX_CATEGORY_LENGTH} characters.`;
    }

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return `Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`;
    }

    if (!VALID_FREQUENCIES.includes(form.frequency)) {
      return "Invalid recurrence frequency.";
    }

    if (!isValidDateString(form.startDate)) {
      return "Please enter a valid start date.";
    }

    if (form.endDate && !isValidDateString(form.endDate)) {
      return "Please enter a valid end date.";
    }

    if (form.endDate && form.endDate < form.startDate) {
      return "End date must be on or after the start date.";
    }

    if (editingId && !isValidId(editingId)) {
      return "Invalid recurring transaction ID.";
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saving || actionId) return;

    setError("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSaving(true);

      const payload = {
        type: form.type,
        amount: Number(form.amount),
        category: form.category.trim(),
        description: form.description.trim(),
        frequency: form.frequency,
        startDate: form.startDate,
        endDate: form.endDate || null,
      };

      const response = await apiRequest(
        editingId ? `${API_URL}/${editingId}` : API_URL,
        {
          method: editingId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.success) {
        throw new Error(
          response.message || "Failed to save recurring transaction."
        );
      }

      setForm({
        ...initialForm,
        startDate: new Date().toISOString().split("T")[0],
      });

      setEditingId(null);
      setShowForm(false);
      setError("");

      await fetchTransactions(false);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (transaction) => {
    if (saving || actionId) return;

    if (!isValidId(transaction._id)) {
      setError("Invalid recurring transaction ID.");
      return;
    }

    setError("");

    setForm({
      type: transaction.type || "expense",
      amount: transaction.amount ?? "",
      category: transaction.category || "",
      description: transaction.description || "",
      frequency: transaction.frequency || "monthly",
      startDate: getDateValue(transaction.startDate),
      endDate: getDateValue(transaction.endDate),
    });

    setEditingId(transaction._id);
    setShowForm(true);
  };

  const handleAction = async (id, action) => {
    if (saving || actionId) return;

    if (!isValidId(id)) {
      setError("Invalid recurring transaction ID.");
      return;
    }

    const allowedActions = ["pause", "resume", "cancel", "delete"];

    if (!allowedActions.includes(action)) {
      setError("Invalid transaction action.");
      return;
    }

    const confirmed =
      action === "delete"
        ? window.confirm(
            "Delete this recurring transaction permanently?"
          )
        : action === "cancel"
        ? window.confirm("Cancel this recurring transaction?")
        : true;

    if (!confirmed) return;

    try {
      setError("");
      setActionId(id);

      const response = await apiRequest(
        action === "delete"
          ? `${API_URL}/${id}`
          : `${API_URL}/${id}/${action}`,
        {
          method: action === "delete" ? "DELETE" : "PATCH",
        }
      );

      if (!response.success) {
        throw new Error(
          response.message || `Failed to ${action} transaction.`
        );
      }

      await fetchTransactions(false);
    } catch (err) {
      setError(err.message || "Action failed.");
    } finally {
      setActionId(null);
    }
  };

  const formatDate = (date) => {
    if (!date) return "—";

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) return "—";

    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatAmount = (amount) => {
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount)) return "₹0.00";

    return numericAmount.toLocaleString("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    });
  };

  const activeCount = transactions.filter(
    (item) => item.status === "active"
  ).length;

  const pausedCount = transactions.filter(
    (item) => item.status === "paused"
  ).length;

  const totalAmount = transactions
    .filter((item) => item.status === "active")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const isBusy = saving || Boolean(actionId);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Recurring Transactions
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage automatically generated recurring income and expenses.
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => {
            if (isBusy) return;

            resetForm();
            setShowForm(true);
          }}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus size={18} />
          Add Recurring
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Active schedules</p>

          <h2 className="mt-2 text-2xl font-bold text-green-600">
            {activeCount}
          </h2>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Paused schedules</p>

          <h2 className="mt-2 text-2xl font-bold text-amber-600">
            {pausedCount}
          </h2>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Active scheduled amount
          </p>

          <h2 className="mt-2 text-2xl font-bold text-indigo-600">
            {formatAmount(totalAmount)}
          </h2>

          <p className="mt-1 text-xs text-gray-400">
            Combined amount per scheduled occurrence
          </p>
        </div>
      </div>

      {/* Error */}
      {error && !showForm && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800">
              {editingId ? "Edit Schedule" : "Create Schedule"}
            </h2>

            <button
              type="button"
              disabled={saving}
              onClick={resetForm}
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Type */}
              <div>
                <label
                  htmlFor="recurring-type"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Transaction Type
                </label>

                <select
                  id="recurring-type"
                  name="type"
                  value={form.type}
                  onChange={handleChange}
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>

              {/* Amount */}
              <div>
                <label
                  htmlFor="recurring-amount"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Amount (₹)
                </label>

                <input
                  id="recurring-amount"
                  type="number"
                  name="amount"
                  min="0.01"
                  max={MAX_AMOUNT}
                  step="0.01"
                  value={form.amount}
                  onChange={handleChange}
                  placeholder="Enter amount"
                  required
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                />
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor="recurring-category"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Category
                </label>

                <input
                  id="recurring-category"
                  type="text"
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                  placeholder="e.g. Rent, Salary"
                  maxLength={MAX_CATEGORY_LENGTH}
                  required
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                />
              </div>

              {/* Frequency */}
              <div>
                <label
                  htmlFor="recurring-frequency"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Frequency
                </label>

                <select
                  id="recurring-frequency"
                  name="frequency"
                  value={form.frequency}
                  onChange={handleChange}
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>

              {/* Start */}
              <div>
                <label
                  htmlFor="recurring-start-date"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  Start Date
                </label>

                <input
                  id="recurring-start-date"
                  type="date"
                  name="startDate"
                  value={form.startDate}
                  onChange={handleChange}
                  required
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                />
              </div>

              {/* End */}
              <div>
                <label
                  htmlFor="recurring-end-date"
                  className="mb-1 block text-sm font-medium text-gray-700"
                >
                  End Date (Optional)
                </label>

                <input
                  id="recurring-end-date"
                  type="date"
                  name="endDate"
                  value={form.endDate}
                  onChange={handleChange}
                  disabled={saving}
                  className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="recurring-description"
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Description
              </label>

              <textarea
                id="recurring-description"
                name="description"
                value={form.description}
                onChange={handleChange}
                placeholder="Optional description"
                rows={3}
                maxLength={MAX_DESCRIPTION_LENGTH}
                disabled={saving}
                className="w-full rounded-xl border border-gray-300 px-3 py-3 outline-none focus:border-indigo-500 disabled:bg-gray-100"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving || Boolean(actionId)}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <LoaderCircle size={18} className="animate-spin" />
                ) : (
                  <Repeat size={18} />
                )}

                {saving
                  ? "Saving..."
                  : editingId
                  ? "Update Schedule"
                  : "Create Schedule"}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={resetForm}
                className="rounded-xl border border-gray-300 px-5 py-3 text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* List */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 p-5">
          <h2 className="font-semibold text-gray-800">
            All Schedules
          </h2>

          <button
            type="button"
            onClick={() => fetchTransactions()}
            disabled={loading || isBusy}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <LoaderCircle
              className="animate-spin text-indigo-600"
              size={32}
            />
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-12 text-center">
            <Repeat className="mx-auto mb-3 text-gray-400" size={40} />

            <p className="font-medium text-gray-600">
              No recurring transactions yet
            </p>

            <p className="mt-1 text-sm text-gray-400">
              Create a schedule to automate your transactions.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {transactions.map((transaction) => {
              const rowBusy = actionId === transaction._id;

              return (
                <div
                  key={transaction._id}
                  className="flex flex-col gap-4 p-5 transition hover:bg-gray-50 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`rounded-xl p-3 ${
                        transaction.type === "income"
                          ? "bg-green-100 text-green-600"
                          : "bg-red-100 text-red-600"
                      }`}
                    >
                      <Repeat size={22} />
                    </div>

                    <div>
                      <h3 className="font-semibold text-gray-800">
                        {transaction.description ||
                          transaction.category}
                      </h3>

                      <p className="mt-1 text-sm text-gray-500">
                        {transaction.category} ·{" "}
                        {transaction.frequency}
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Starts: {formatDate(transaction.startDate)}
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Next due: {formatDate(transaction.nextDueDate)}
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Last generated:{" "}
                        {formatDate(transaction.lastGeneratedDate)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                    <div className="text-left lg:text-right">
                      <p
                        className={`font-bold ${
                          transaction.type === "income"
                            ? "text-green-600"
                            : "text-red-600"
                        }`}
                      >
                        {transaction.type === "income" ? "+" : "-"}
                        {formatAmount(transaction.amount)}
                      </p>

                      <span
                        className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-medium ${
                          transaction.status === "active"
                            ? "bg-green-100 text-green-700"
                            : transaction.status === "paused"
                            ? "bg-amber-100 text-amber-700"
                            : transaction.status === "completed"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {transaction.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {transaction.status === "active" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAction(transaction._id, "pause")
                          }
                          title="Pause"
                          className="rounded-lg border border-amber-200 p-2 text-amber-600 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {rowBusy ? (
                            <LoaderCircle
                              size={17}
                              className="animate-spin"
                            />
                          ) : (
                            <Pause size={17} />
                          )}
                        </button>
                      )}

                      {transaction.status === "paused" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAction(transaction._id, "resume")
                          }
                          title="Resume"
                          className="rounded-lg border border-green-200 p-2 text-green-600 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {rowBusy ? (
                            <LoaderCircle
                              size={17}
                              className="animate-spin"
                            />
                          ) : (
                            <Play size={17} />
                          )}
                        </button>
                      )}

                      {(transaction.status === "active" ||
                        transaction.status === "paused") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleAction(transaction._id, "cancel")
                          }
                          title="Cancel schedule"
                          className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <X size={17} />
                        </button>
                      )}

                      {transaction.status !== "cancelled" &&
                        transaction.status !== "completed" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleEdit(transaction)}
                            title="Edit"
                            className="rounded-lg border border-indigo-200 p-2 text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Pencil size={17} />
                          </button>
                        )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleAction(transaction._id, "delete")
                        }
                        title="Delete"
                        className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {rowBusy ? (
                          <LoaderCircle
                            size={17}
                            className="animate-spin"
                          />
                        ) : (
                          <Trash2 size={17} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default RecurringTransactionsPage;