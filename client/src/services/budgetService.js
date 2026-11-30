
import axios from "axios";

const API_URL = "http://localhost:5000/api/budgets";

const API = axios.create({
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

const validateMonth = (month) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month))) {
    throw new Error("Invalid month. Expected YYYY-MM.");
  }
};

export const getBudget = async (month) => {
  validateMonth(month);

  const response = await API.get(API_URL, {
    params: { month },
  });

  return response.data;
};

export const saveBudget = async (budgetData) => {
  const response = await API.post(API_URL, budgetData);
  return response.data;
};

export const getBudgetProgress = async (month) => {
  validateMonth(month);

  const response = await API.get(`${API_URL}/progress`, {
    params: { month },
  });

  return response.data;
};
