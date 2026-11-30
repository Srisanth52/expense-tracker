import { useEffect, useState } from "react";
import {
  Target,
  Plus,
  Pencil,
  Trash2,
  X,
  Wallet,
  CalendarDays,
  TrendingUp,
  LoaderCircle,
  PiggyBank,
  CircleDollarSign,
  CheckCircle2,
} from "lucide-react";

const API_URL = "http://localhost:5000/api/savings-goals";

const MAX_AMOUNT = 1000000000;

const CATEGORIES = [
  "General",
  "Emergency Fund",
  "Travel",
  "Education",
  "Gadgets",
  "Vehicle",
  "Home",
  "Other",
];

const EMPTY_FORM = {
  name: "",
  targetAmount: "",
  currentAmount: "0",
  deadline: "",
  category: "General",
  description: "",
};

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const validateId = (id) => {
  if (!/^[a-fA-F0-9]{24}$/.test(String(id))) {
    throw new Error("Invalid savings goal ID.");
  }
};

const getProgress = (goal) =>
  goal.targetAmount > 0
    ? Math.min(
        100,
        Math.round((goal.currentAmount / goal.targetAmount) * 100)
      )
    : 0;

const getGoalStatus = (goal) => {
  if (goal.currentAmount >= goal.targetAmount) return "completed";

  const deadline = new Date(goal.deadline);
  const today = new Date();

  today.setHours(0, 0, 0, 0);
  deadline.setHours(0, 0, 0, 0);

  if (deadline < today) return "overdue";

  return "active";
};

const getDaysRemaining = (deadline) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const targetDate = new Date(deadline);
  targetDate.setHours(0, 0, 0, 0);

  return Math.ceil((targetDate - today) / (1000 * 60 * 60 * 24));
};

async function apiRequest(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.errors?.join(", ") ||
          data.message ||
          "Savings goals request failed."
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

export default function SavingsGoalsPage() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [contributionOpen, setContributionOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [selectedGoal, setSelectedGoal] = useState(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const fetchGoals = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest(API_URL);

      const data = response.data ?? response.goals ?? response;

      setGoals(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load savings goals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGoals();
  }, []);

  const openCreateModal = () => {
    setEditingGoal(null);
    setForm(EMPTY_FORM);
    setError("");
    setModalOpen(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);

    setForm({
      name: goal.name || "",
      targetAmount: String(goal.targetAmount ?? ""),
      currentAmount: String(goal.currentAmount ?? 0),
      deadline: goal.deadline
        ? new Date(goal.deadline).toISOString().split("T")[0]
        : "",
      category: goal.category || "General",
      description: goal.description || "",
    });

    setError("");
    setModalOpen(true);
  };

  const closeGoalModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingGoal(null);
    setForm(EMPTY_FORM);
  };

  const closeContributionModal = () => {
    if (saving) return;

    setContributionOpen(false);
    setSelectedGoal(null);
    setContributionAmount("");
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saving) return;

    const target = Number(form.targetAmount);
    const current = Number(form.currentAmount);

    if (!form.name.trim()) {
      alert("Please enter a goal name.");
      return;
    }

    if (form.name.trim().length > 100) {
      alert("Goal name must not exceed 100 characters.");
      return;
    }

    if (
      !Number.isFinite(target) ||
      target <= 0 ||
      target > MAX_AMOUNT
    ) {
      alert("Target amount must be valid and within the allowed limit.");
      return;
    }

    if (
      !Number.isFinite(current) ||
      current < 0 ||
      current > MAX_AMOUNT
    ) {
      alert("Current amount must be valid and within the allowed limit.");
      return;
    }

    if (current > target) {
      alert("Current savings cannot exceed the target.");
      return;
    }

    if (!form.deadline || !Number.isFinite(new Date(form.deadline).getTime())) {
      alert("Please select a valid deadline.");
      return;
    }

    if (form.description.length > 300) {
      alert("Description must not exceed 300 characters.");
      return;
    }

    if (editingGoal) {
      try {
        validateId(editingGoal._id);
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        name: form.name.trim(),
        targetAmount: target,
        currentAmount: current,
        deadline: form.deadline,
        category: form.category,
        description: form.description.trim(),
      };

      await apiRequest(
        editingGoal
          ? `${API_URL}/${editingGoal._id}`
          : API_URL,
        {
          method: editingGoal ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );

      setModalOpen(false);
      setForm(EMPTY_FORM);
      setEditingGoal(null);

      await fetchGoals();
    } catch (err) {
      alert(err.message || "Failed to save goal.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (goal) => {
    if (deletingId || saving) return;

    const confirmed = window.confirm(
      `Delete "${goal.name}" savings goal?`
    );

    if (!confirmed) return;

    try {
      validateId(goal._id);
    } catch (err) {
      setError(err.message);
      return;
    }

    setError("");
    setDeletingId(goal._id);

    try {
      await apiRequest(`${API_URL}/${goal._id}`, {
        method: "DELETE",
      });

      await fetchGoals();
    } catch (err) {
      setError(err.message || "Failed to delete goal.");
    } finally {
      setDeletingId(null);
    }
  };

  const openContributionModal = (goal) => {
    setSelectedGoal(goal);
    setContributionAmount("");
    setError("");
    setContributionOpen(true);
  };

  const handleContribution = async (e) => {
    e.preventDefault();

    if (saving || !selectedGoal) return;

    try {
      validateId(selectedGoal._id);
    } catch (err) {
      alert(err.message);
      return;
    }

    const amount = Number(contributionAmount);
    const remaining =
      Number(selectedGoal.targetAmount) -
      Number(selectedGoal.currentAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > MAX_AMOUNT
    ) {
      alert("Enter a valid contribution amount.");
      return;
    }

    if (amount > remaining) {
      alert("Contribution exceeds the remaining amount.");
      return;
    }

    try {
      setSaving(true);

      await apiRequest(`${API_URL}/${selectedGoal._id}/contribute`, {
        method: "PATCH",
        body: JSON.stringify({ amount }),
      });

      setContributionOpen(false);
      setSelectedGoal(null);
      setContributionAmount("");

      await fetchGoals();
    } catch (err) {
      alert(err.message || "Failed to add contribution.");
    } finally {
      setSaving(false);
    }
  };

  const totalTarget = goals.reduce(
    (sum, goal) => sum + Number(goal.targetAmount || 0),
    0
  );

  const totalSaved = goals.reduce(
    (sum, goal) => sum + Number(goal.currentAmount || 0),
    0
  );

  const activeGoals = goals.filter(
    (goal) => getGoalStatus(goal) === "active"
  ).length;

  const completedGoals = goals.filter(
    (goal) => getGoalStatus(goal) === "completed"
  ).length;

  const overdueGoals = goals.filter(
    (goal) => getGoalStatus(goal) === "overdue"
  ).length;

  const overallProgress =
    totalTarget > 0
      ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Savings Goals
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Track your savings and achieve your financial goals.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          disabled={Boolean(deletingId)}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          <Plus size={18} />
          Create Goal
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Saved"
          value={formatCurrency(totalSaved)}
          icon={Wallet}
          color="emerald"
        />

        <SummaryCard
          title="Total Target"
          value={formatCurrency(totalTarget)}
          icon={Target}
          color="indigo"
        />

        <SummaryCard
          title="Active Goals"
          value={activeGoals}
          icon={TrendingUp}
          color="blue"
        />

        <SummaryCard
          title="Completed Goals"
          value={completedGoals}
          icon={CheckCircle2}
          color="amber"
        />
      </div>

      {/* OVERALL PROGRESS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Overall Savings Progress
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Progress across all your savings goals
            </p>
          </div>

          <span className="text-2xl font-bold text-indigo-600">
            {overallProgress}%
          </span>
        </div>

        <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-500"
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        <div className="mt-3 flex justify-between gap-3 text-sm">
          <span className="font-medium text-slate-600">
            {formatCurrency(totalSaved)} saved
          </span>

          <span className="text-slate-500">
            {formatCurrency(totalTarget)} target
          </span>
        </div>
      </div>

      {/* STATUS ALERTS */}
      {overdueGoals > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          You have {overdueGoals} overdue savings goal
          {overdueGoals > 1 ? "s" : ""}. Consider adjusting
          {overdueGoals > 1 ? " their" : " its"} deadline.
        </div>
      )}

      {/* LOADING */}
      {loading && (
        <div className="flex justify-center py-16">
          <LoaderCircle className="animate-spin text-indigo-600" size={32} />
        </div>
      )}

      {/* ERROR */}
      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
          <p className="font-semibold">{error}</p>

          <button
            onClick={fetchGoals}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && !error && goals.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <PiggyBank size={48} className="mx-auto text-indigo-400" />

          <h3 className="mt-4 text-lg font-bold text-slate-800">
            No savings goals yet
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Create your first savings goal and start tracking your progress.
          </p>

          <button
            onClick={openCreateModal}
            className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Create Your First Goal
          </button>
        </div>
      )}

      {/* GOAL CARDS */}
      {!loading && !error && goals.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {goals.map((goal) => {
            const progress = getProgress(goal);
            const status = getGoalStatus(goal);
            const remaining = Math.max(
              0,
              goal.targetAmount - goal.currentAmount
            );
            const days = getDaysRemaining(goal.deadline);

            return (
              <div
                key={goal._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6"
              >
                {/* CARD HEADER */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                      <Target size={22} />
                    </div>

                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-bold text-slate-800">
                        {goal.name}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        {goal.category || "General"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => openEditModal(goal)}
                      disabled={Boolean(deletingId) || saving}
                      title="Edit goal"
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-40"
                    >
                      <Pencil size={17} />
                    </button>

                    <button
                      onClick={() => handleDelete(goal)}
                      disabled={Boolean(deletingId) || saving}
                      title="Delete goal"
                      className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    >
                      {deletingId === goal._id ? (
                        <LoaderCircle size={17} className="animate-spin" />
                      ) : (
                        <Trash2 size={17} />
                      )}
                    </button>
                  </div>
                </div>

                {/* STATUS */}
                <div className="mt-4">
                  <StatusBadge status={status} />
                </div>

                {/* PROGRESS */}
                <div className="mt-5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-500">
                      Progress
                    </span>

                    <span className="font-bold text-indigo-600">
                      {progress}%
                    </span>
                  </div>

                  <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        status === "completed"
                          ? "bg-emerald-500"
                          : "bg-indigo-600"
                      }`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>

                {/* AMOUNTS */}
                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-emerald-50 p-4">
                    <p className="text-xs font-medium text-emerald-700">
                      Saved
                    </p>

                    <p className="mt-2 break-words text-lg font-bold text-emerald-700">
                      {formatCurrency(goal.currentAmount)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-indigo-50 p-4">
                    <p className="text-xs font-medium text-indigo-700">
                      Target
                    </p>

                    <p className="mt-2 break-words text-lg font-bold text-indigo-700">
                      {formatCurrency(goal.targetAmount)}
                    </p>
                  </div>
                </div>

                {/* REMAINING */}
                <div className="mt-4 flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-500">Remaining</span>

                  <span className="font-semibold text-slate-800">
                    {formatCurrency(remaining)}
                  </span>
                </div>

                {/* DEADLINE */}
                <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                  <CalendarDays size={16} />

                  <span>
                    {new Date(goal.deadline).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>

                  <span className="ml-auto">
                    {status === "completed"
                      ? "Completed"
                      : status === "overdue"
                        ? `${Math.abs(days)} days overdue`
                        : days === 0
                          ? "Due today"
                          : `${days} days left`}
                  </span>
                </div>

                {/* DESCRIPTION */}
                {goal.description && (
                  <p className="mt-4 break-words text-sm text-slate-500">
                    {goal.description}
                  </p>
                )}

                {/* CONTRIBUTION */}
                {status !== "completed" && (
                  <button
                    onClick={() => openContributionModal(goal)}
                    disabled={Boolean(deletingId) || saving}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CircleDollarSign size={18} />
                    Add Savings
                  </button>
                )}

                {status === "completed" && (
                  <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 size={18} />
                    Goal Achieved
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-lg font-bold text-slate-800">
                {editingGoal ? "Edit Savings Goal" : "Create Savings Goal"}
              </h2>

              <button
                onClick={closeGoalModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <FormField label="Goal Name">
                <input
                  name="name"
                  value={form.name}
                  onChange={handleFormChange}
                  placeholder="e.g. Buy a laptop"
                  maxLength={100}
                  required
                  className="form-input"
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Target Amount (₹)">
                  <input
                    name="targetAmount"
                    type="number"
                    min="0.01"
                    max={MAX_AMOUNT}
                    step="0.01"
                    value={form.targetAmount}
                    onChange={handleFormChange}
                    placeholder="50000"
                    required
                    className="form-input"
                  />
                </FormField>

                <FormField label="Current Savings (₹)">
                  <input
                    name="currentAmount"
                    type="number"
                    min="0"
                    max={MAX_AMOUNT}
                    step="0.01"
                    value={form.currentAmount}
                    onChange={handleFormChange}
                    placeholder="0"
                    required
                    className="form-input"
                  />
                </FormField>
              </div>

              <FormField label="Deadline">
                <input
                  name="deadline"
                  type="date"
                  value={form.deadline}
                  onChange={handleFormChange}
                  required
                  className="form-input"
                />
              </FormField>

              <FormField label="Category">
                <select
                  name="category"
                  value={form.category}
                  onChange={handleFormChange}
                  className="form-input"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Description">
                <textarea
                  name="description"
                  value={form.description}
                  onChange={handleFormChange}
                  placeholder="Optional goal description"
                  rows={3}
                  maxLength={300}
                  className="form-input resize-none"
                />
              </FormField>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeGoalModal}
                  disabled={saving}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving && (
                    <LoaderCircle size={18} className="animate-spin" />
                  )}

                  {editingGoal ? "Update Goal" : "Create Goal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONTRIBUTION MODAL */}
      {contributionOpen && selectedGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-5">
              <h2 className="text-lg font-bold text-slate-800">
                Add Savings
              </h2>

              <button
                onClick={closeContributionModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleContribution} className="space-y-5 p-5">
              <div className="rounded-xl bg-indigo-50 p-4">
                <p className="font-semibold text-indigo-800">
                  {selectedGoal.name}
                </p>

                <p className="mt-2 text-sm text-indigo-600">
                  Remaining:{" "}
                  {formatCurrency(
                    selectedGoal.targetAmount -
                      selectedGoal.currentAmount
                  )}
                </p>
              </div>

              <FormField label="Contribution Amount (₹)">
                <input
                  type="number"
                  min="0.01"
                  max={
                    selectedGoal.targetAmount -
                    selectedGoal.currentAmount
                  }
                  step="0.01"
                  value={contributionAmount}
                  onChange={(e) => setContributionAmount(e.target.value)}
                  placeholder="Enter amount"
                  required
                  className="form-input"
                />
              </FormField>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeContributionModal}
                  disabled={saving}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving && (
                    <LoaderCircle size={18} className="animate-spin" />
                  )}
                  Add Amount
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// SUMMARY CARD
function SummaryCard({ title, value, icon: Icon, color }) {
  const colors = {
    emerald: "bg-emerald-50 text-emerald-600",
    indigo: "bg-indigo-50 text-indigo-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>

        <div className={`rounded-xl p-3 ${colors[color]}`}>
          <Icon size={20} />
        </div>
      </div>

      <p className="mt-4 break-words text-2xl font-bold text-slate-800">
        {value}
      </p>
    </div>
  );
}

// STATUS BADGE
function StatusBadge({ status }) {
  const styles = {
    active: "bg-blue-50 text-blue-700",
    completed: "bg-emerald-50 text-emerald-700",
    overdue: "bg-amber-50 text-amber-700",
  };

  const labels = {
    active: "Active",
    completed: "Completed",
    overdue: "Overdue",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

// FORM FIELD
function FormField({ label, children }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700">
        {label}
      </label>

      {children}
    </div>
  );
}