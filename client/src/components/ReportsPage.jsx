import { useEffect, useMemo, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const EXPENSE_API = "http://localhost:5000/api/expenses";
const INCOME_API = "http://localhost:5000/api/income";

const REQUEST_TIMEOUT = 10000;
const MAX_EXPORT_ROWS = 50000;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const formatDate = (date) => {
  if (!date) return "-";

  const parsed = new Date(date);

  return Number.isNaN(parsed.getTime())
    ? "-"
    : parsed.toLocaleDateString("en-IN");
};

const getDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const isValidDateInput = (date) => {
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

const normalizeTransactions = (items, type) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    id: item._id || "",
    type,
    amount: Number(item.amount) || 0,
    category: item.category || "Uncategorized",
    description: item.description || item.source || "",
    date: item.date || "",
    paymentMethod: item.paymentMethod || item.source || "-",
  }));

// Neutralize spreadsheet formulas in exported text.
const sanitizeSpreadsheetText = (value) => {
  const text = String(value ?? "");

  if (/^[\s\u0000-\u001F]*[=+\-@]/.test(text)) {
    return `'${text}`;
  }

  return text;
};

const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.style.display = "none";

  document.body.appendChild(link);
  link.click();
  link.remove();

  // Delay revocation to give the browser time to process the download.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const escapeCSV = (value) => {
  const text = sanitizeSpreadsheetText(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const apiRequest = async (url, signal) => {
  const controller = new AbortController();

  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  );

  const abortFromParent = () => controller.abort();

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", abortFromParent, {
        once: true,
      });
    }
  }

  try {
    const response = await fetch(url, {
      signal: controller.signal,
    });

    let result;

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

    if (!Array.isArray(result.data)) {
      throw new Error("Invalid server response.");
    }

    return result.data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out or was cancelled.");
    }

    if (err instanceof TypeError) {
      throw new Error(
        "Unable to connect to the server. Check your connection."
      );
    }

    throw err;
  } finally {
    window.clearTimeout(timeoutId);

    if (signal) {
      signal.removeEventListener("abort", abortFromParent);
    }
  }
};

export default function ReportsPage() {
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

  const [startDate, setStartDate] = useState(
    getDateInputValue(firstDay)
  );

  const [endDate, setEndDate] = useState(
    getDateInputValue(today)
  );

  const [expenses, setExpenses] = useState([]);
  const [income, setIncome] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState("");

  const fetchTransactions = async (showLoader = true) => {
    if (showLoader) setLoading(true);

    setError("");

    try {
      const [expenseData, incomeData] = await Promise.all([
        apiRequest(EXPENSE_API),
        apiRequest(INCOME_API),
      ]);

      setExpenses(normalizeTransactions(expenseData, "Expense"));
      setIncome(normalizeTransactions(incomeData, "Income"));
    } catch (err) {
      setError(err.message || "Failed to load report data.");
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadInitialData = async () => {
      setLoading(true);
      setError("");

      try {
        const [expenseData, incomeData] = await Promise.all([
          apiRequest(EXPENSE_API, controller.signal),
          apiRequest(INCOME_API, controller.signal),
        ]);

        setExpenses(normalizeTransactions(expenseData, "Expense"));
        setIncome(normalizeTransactions(incomeData, "Income"));
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Failed to load report data.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadInitialData();

    return () => controller.abort();
  }, []);

  const allTransactions = useMemo(
    () =>
      [...expenses, ...income].sort(
        (a, b) => new Date(b.date) - new Date(a.date)
      ),
    [expenses, income]
  );

  const dateValidationError = useMemo(() => {
    if (!isValidDateInput(startDate) || !isValidDateInput(endDate)) {
      return "Please select valid report dates.";
    }

    if (startDate > endDate) {
      return "Start date cannot be after end date.";
    }

    return "";
  }, [startDate, endDate]);

  const filteredTransactions = useMemo(() => {
    if (dateValidationError) return [];

    return allTransactions.filter((transaction) => {
      if (!transaction.date) return false;

      const parsedDate = new Date(transaction.date);

      if (Number.isNaN(parsedDate.getTime())) return false;

      const transactionDate = getDateInputValue(parsedDate);

      return (
        transactionDate >= startDate &&
        transactionDate <= endDate
      );
    });
  }, [allTransactions, startDate, endDate, dateValidationError]);

  const expenseTransactions = filteredTransactions.filter(
    (transaction) => transaction.type === "Expense"
  );

  const incomeTransactions = filteredTransactions.filter(
    (transaction) => transaction.type === "Income"
  );

  const totalExpense = expenseTransactions.reduce(
    (sum, transaction) => sum + transaction.amount,
    0
  );

  const totalIncome = incomeTransactions.reduce(
    (sum, transaction) => sum + transaction.amount,
    0
  );

  const netBalance = totalIncome - totalExpense;

  const exportData = filteredTransactions.map((transaction) => ({
    Date: formatDate(transaction.date),
    Type: transaction.type,
    Category: sanitizeSpreadsheetText(transaction.category),
    Description: sanitizeSpreadsheetText(transaction.description),
    Amount: transaction.amount,
    "Payment Method / Source": sanitizeSpreadsheetText(
      transaction.paymentMethod
    ),
  }));

  const summaryData = [
    { Metric: "Report Start Date", Value: startDate },
    { Metric: "Report End Date", Value: endDate },
    { Metric: "Total Income", Value: totalIncome },
    { Metric: "Total Expenses", Value: totalExpense },
    { Metric: "Net Balance", Value: netBalance },
    { Metric: "Transaction Count", Value: filteredTransactions.length },
  ];

  const validateExport = () => {
    if (dateValidationError) {
      alert(dateValidationError);
      return false;
    }

    if (filteredTransactions.length === 0) {
      alert("No transactions found for the selected date range.");
      return false;
    }

    if (filteredTransactions.length > MAX_EXPORT_ROWS) {
      alert(
        `The report exceeds the maximum export limit of ${MAX_EXPORT_ROWS.toLocaleString("en-IN")} transactions.`
      );
      return false;
    }

    return true;
  };

  // CSV Export
  const exportCSV = () => {
    if (exporting || !validateExport()) return;

    setExporting("csv");

    try {
      const headers = Object.keys(exportData[0]);

      const csvContent = [
        headers.map(escapeCSV).join(","),
        ...exportData.map((row) =>
          headers.map((header) => escapeCSV(row[header])).join(",")
        ),
      ].join("\r\n");

      const blob = new Blob(["\uFEFF", csvContent], {
        type: "text/csv;charset=utf-8;",
      });

      downloadBlob(
        blob,
        `ExpenseFlow_Report_${startDate}_${endDate}.csv`
      );
    } catch (err) {
      alert(`CSV export failed: ${err.message}`);
    } finally {
      setExporting("");
    }
  };

  // Excel Export
  const exportExcel = async () => {
    if (exporting || !validateExport()) return;

    setExporting("excel");

    try {
      const workbook = new ExcelJS.Workbook();

      workbook.creator = "ExpenseFlow";
      workbook.created = new Date();

      const summarySheet = workbook.addWorksheet("Summary");

      summarySheet.addRow(["Metric", "Value"]);

      summaryData.forEach((item) =>
        summarySheet.addRow([
          sanitizeSpreadsheetText(item.Metric),
          typeof item.Value === "string"
            ? sanitizeSpreadsheetText(item.Value)
            : item.Value,
        ])
      );

      summarySheet.getRow(1).font = { bold: true };

      summarySheet.columns = [
        { width: 25 },
        { width: 30 },
      ];

      const transactionSheet = workbook.addWorksheet("Transactions");

      const headers = Object.keys(exportData[0]);

      transactionSheet.addRow(headers.map(sanitizeSpreadsheetText));

      exportData.forEach((item) =>
        transactionSheet.addRow(
          headers.map((header) => {
            const value = item[header];

            return typeof value === "string"
              ? sanitizeSpreadsheetText(value)
              : value;
          })
        )
      );

      transactionSheet.getRow(1).font = { bold: true };

      transactionSheet.columns = [
        { width: 18 },
        { width: 15 },
        { width: 20 },
        { width: 35 },
        { width: 15 },
        { width: 25 },
      ];

      const buffer = await workbook.xlsx.writeBuffer();

      downloadBlob(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        `ExpenseFlow_Report_${startDate}_${endDate}.xlsx`
      );
    } catch (err) {
      alert(`Excel export failed: ${err.message}`);
    } finally {
      setExporting("");
    }
  };

  // PDF Export
  const exportPDF = () => {
    if (exporting || !validateExport()) return;

    setExporting("pdf");

    try {
      const doc = new jsPDF();

      doc.setFontSize(20);
      doc.text("ExpenseFlow Financial Report", 14, 20);

      doc.setFontSize(10);
      doc.text(`Period: ${startDate} to ${endDate}`, 14, 28);

      doc.setFontSize(12);
      doc.text(`Total Income: ${formatCurrency(totalIncome)}`, 14, 40);
      doc.text(`Total Expenses: ${formatCurrency(totalExpense)}`, 14, 48);
      doc.text(`Net Balance: ${formatCurrency(netBalance)}`, 14, 56);
      doc.text(`Transactions: ${filteredTransactions.length}`, 14, 64);

      autoTable(doc, {
        startY: 72,
        head: [["Date", "Type", "Category", "Description", "Amount"]],
        body: filteredTransactions.map((transaction) => [
          formatDate(transaction.date),
          transaction.type,
          String(transaction.category || "-").slice(0, 100),
          String(transaction.description || "-").slice(0, 300),
          formatCurrency(transaction.amount),
        ]),
        styles: {
          fontSize: 8,
          cellPadding: 3,
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: [79, 70, 229],
        },
      });

      doc.save(
        `ExpenseFlow_Report_${startDate}_${endDate}.pdf`
      );
    } catch (err) {
      alert(`PDF export failed: ${err.message}`);
    } finally {
      setExporting("");
    }
  };

  const statCards = [
    {
      title: "Total Income",
      value: totalIncome,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Total Expenses",
      value: totalExpense,
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
    {
      title: "Net Balance",
      value: netBalance,
      color: netBalance >= 0 ? "text-emerald-600" : "text-rose-600",
      bg: netBalance >= 0 ? "bg-emerald-50" : "bg-rose-50",
    },
  ];

  const isBusy = loading || exporting !== "";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            Financial Reports
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Filter and export your financial transactions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchTransactions()}
          disabled={isBusy}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Report Period */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-semibold text-slate-800">
          Report Period
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="report-start-date"
              className="mb-2 block text-sm font-medium text-slate-600"
            >
              Start Date
            </label>

            <input
              id="report-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label
              htmlFor="report-end-date"
              className="mb-2 block text-sm font-medium text-slate-600"
            >
              End Date
            </label>

            <input
              id="report-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {dateValidationError && (
          <p className="mt-3 text-sm text-rose-600">
            {dateValidationError}
          </p>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {statCards.map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className={`mb-3 inline-flex rounded-xl p-3 ${card.bg}`}>
              <FileText size={20} className={card.color} />
            </div>

            <p className="text-sm text-slate-500">
              {card.title}
            </p>

            <h3 className={`mt-2 text-2xl font-bold ${card.color}`}>
              {formatCurrency(card.value)}
            </h3>
          </div>
        ))}
      </div>

      {/* Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 font-semibold text-slate-800">
          Export Reports
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={exportCSV}
            disabled={isBusy || dateValidationError !== ""}
            className="flex items-center justify-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet size={20} />

            {exporting === "csv" ? "Exporting..." : "Download CSV"}
          </button>

          <button
            type="button"
            onClick={exportExcel}
            disabled={isBusy || dateValidationError !== ""}
            className="flex items-center justify-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet size={20} />

            {exporting === "excel" ? "Exporting..." : "Download Excel"}
          </button>

          <button
            type="button"
            onClick={exportPDF}
            disabled={isBusy || dateValidationError !== ""}
            className="flex items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={20} />

            {exporting === "pdf" ? "Exporting..." : "Download PDF"}
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Exports contain transactions within the selected date range.
        </p>
      </div>

      {/* Transactions */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <h3 className="font-semibold text-slate-800">
            Report Transactions
          </h3>

          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
            {filteredTransactions.length} records
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-slate-500">
            <LoaderCircle size={20} className="animate-spin" />
            Loading transactions...
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600">
            <p role="alert">{error}</p>

            <button
              type="button"
              onClick={() => fetchTransactions()}
              disabled={isBusy}
              className="mt-2 font-medium underline disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        ) : dateValidationError ? (
          <div className="p-10 text-center text-slate-500">
            Please correct the report dates.
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            No transactions found for this date range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 text-left font-medium">
                    Date
                  </th>

                  <th className="px-5 py-3 text-left font-medium">
                    Type
                  </th>

                  <th className="px-5 py-3 text-left font-medium">
                    Category
                  </th>

                  <th className="px-5 py-3 text-left font-medium">
                    Description
                  </th>

                  <th className="px-5 py-3 text-right font-medium">
                    Amount
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.map((transaction, index) => (
                  <tr
                    key={transaction.id || `${transaction.type}-${index}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-5 py-4">
                      {formatDate(transaction.date)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          transaction.type === "Income"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {transaction.type}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      {transaction.category}
                    </td>

                    <td className="max-w-xs truncate px-5 py-4">
                      {transaction.description || "-"}
                    </td>

                    <td
                      className={`whitespace-nowrap px-5 py-4 text-right font-semibold ${
                        transaction.type === "Income"
                          ? "text-emerald-600"
                          : "text-rose-600"
                      }`}
                    >
                      {formatCurrency(transaction.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}