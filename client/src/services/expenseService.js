
import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:5000/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Validate MongoDB IDs before making ID-based requests
const validateId = (id) => {
  if (!/^[a-fA-F0-9]{24}$/.test(String(id))) {
    throw new Error("Invalid expense ID");
  }
};

export const getExpenses = async () => {
  const response = await API.get("/expenses");
  return response.data;
};

export const getExpenseSummary = async () => {
  const response = await API.get("/expenses/summary");
  return response.data;
};

export const createExpense = async (expense) => {
  const response = await API.post("/expenses", expense);
  return response.data;
};

export const updateExpense = async (id, expense) => {
  validateId(id);

  const response = await API.put(`/expenses/${id}`, expense);
  return response.data;
};

export const deleteExpense = async (id) => {
  validateId(id);

  const response = await API.delete(`/expenses/${id}`);
  return response.data;
};
