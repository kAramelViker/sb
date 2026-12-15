import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import { Doughnut, Bar } from "react-chartjs-2";
import "./App.css";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

const API_URL = "http://127.0.0.1:8080/expenses";

const categories = [
  "Food",
  "Transport",
  "Housing",
  "Bills",
  "Shopping",
  "Health",
  "Entertainment",
  "Other",
];

function formatMoney(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function getLocalDateString() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function App() {
  const [expenses, setExpenses] = useState([]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food");
  const [date, setDate] = useState(getLocalDateString());

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [fileStatus, setFileStatus] = useState("");

  const [timeframe, setTimeframe] = useState("month");

  async function readExpenses() {
    try {
      await fetchExpenses();
      setFileStatus("Loaded expenses from the server.");
    } catch {
      setFileStatus("Could not load expenses from the server.");
    }
  }

  async function writeExpenses() {
    try {
      await axios.put(`${API_URL}/io`, expenses);
      setFileStatus("Saved expenses to the server.");
    } catch (error) {
      console.error("Could not save expenses:", error);
      setFileStatus("Could not save expenses to the server.");
    }
  }


  async function fetchExpenses() {
    try {
      setStatus("");
      const response = await axios.get(API_URL);

      const data = Array.isArray(response.data) ? response.data : [];
      setExpenses(
        data.map((expense) => ({
          ...expense,
          amount: Number(expense.amount) || 0,
          category: expense.category || "Other",
          date: expense.date || "",
        }))
      );
    } catch (error) {
      console.error("Could not fetch expenses:", error);
      setStatus("Could not load expenses. Check that your API server is running.");
    }
  }

  useEffect(() => {
    fetchExpenses();
  }, []);

  const total = useMemo(
    () => expenses.reduce((sum, expense) => sum + expense.amount, 0),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return expenses.filter((expense) => {
      const matchesSearch = (expense.description || "")
        .toLowerCase()
        .includes(query);

      const matchesCategory =
        !categoryFilter || expense.category === categoryFilter;

      const matchesMonth =
        !monthFilter || expense.date.startsWith(monthFilter);

      return matchesSearch && matchesCategory && matchesMonth;
    });
  }, [expenses, search, categoryFilter, monthFilter]);

  const categoryChartData = useMemo(() => {
    const totalsByCategory = {};

    expenses.forEach((expense) => {
      totalsByCategory[expense.category] =
        (totalsByCategory[expense.category] || 0) + expense.amount;
    });

    return {
      labels: Object.keys(totalsByCategory),
      datasets: [
        {
          label: "Spending",
          data: Object.values(totalsByCategory),
          backgroundColor: [
            "#2563eb",
            "#16a34a",
            "#f97316",
            "#9333ea",
            "#e11d48",
            "#0891b2",
            "#ca8a04",
            "#64748b",
          ],
        },
      ],
    };
  }, [expenses]);



  async function deleteExpense(id) {
    try {
      await axios.delete(`${API_URL}/${encodeURIComponent(id)}`);
      await fetchExpenses();
    } catch (error) {
      console.error("Could not delete expense:", error);
      setStatus("Could not delete expense.");
    }
  }

  const timeframeChartData = useMemo(() => {
    const periods = new Map();
    const categorySet = new Set();

    function getPeriod(dateString) {
      // Parse as UTC to avoid date shifting in some time zones.
      const date = new Date(`${dateString}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) return null;

      if (timeframe === "day") {
        getLocalDateString()
      }
      if (timeframe === "week") {
        // Start the week on Monday.
        const monday = new Date(date);
        const daysSinceMonday = (date.getUTCDay() + 6) % 7;
        monday.setUTCDate(date.getUTCDate() - daysSinceMonday);
        return getLocalDateString()
      }
      if (timeframe === "year") {
        return String(date.getUTCFullYear());
      }
      // Default: month
      return date.toISOString().slice(0, 7);
    }

    expenses.forEach((expense) => {
      if (!expense.date) return;

      const period = getPeriod(expense.date);
      if (!period) return;

      const categoryName = expense.category || "Other";
      categorySet.add(categoryName);

      if (!periods.has(period)) {
        periods.set(period, {});
      }

      const periodTotals = periods.get(period);
      periodTotals[categoryName] =
        (periodTotals[categoryName] || 0) + expense.amount;
    });

    const labels = [...periods.keys()].sort().slice(-12);
    const chartCategories = [...categorySet].sort();

    const colors = [
      "#2563eb",
      "#16a34a",
      "#f97316",
      "#9333ea",
      "#e11d48",
      "#0891b2",
      "#ca8a04",
      "#64748b",
    ];

    return {
      labels,
      datasets: chartCategories.map((categoryName, index) => ({
        label: categoryName,
        data: labels.map((period) => periods.get(period)[categoryName] || 0),
        backgroundColor: colors[index % colors.length],
      })),
    };
  }, [expenses, timeframe]);


  async function handleSubmit(event) {
    event.preventDefault();

    const parsedAmount = Number(amount);

    if (!description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || !date) {
      setStatus("Enter a description, valid amount, and date.");
      return;
    }

    setLoading(true);
    setStatus("");

    try {
      await axios.post(API_URL, {
        description: description.trim(),
        amount: parsedAmount,
        category,
        date,
      });

      setDescription("");
      setAmount("");
      setCategory("Food");
      setDate(new Date().toISOString().slice(0, 10));

      await fetchExpenses();
    } catch (error) {
      console.error("Could not add expense:", error);
      setStatus("Could not add expense. Check that your API accepts category and date.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="App">
      <h1>Expense Tracker</h1>

      <form className="expense-form" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          required
        />

        <input
          type="number"
          placeholder="Amount"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          required
        />

        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Category"
        >
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? "Adding..." : "Add Expense"}
        </button>
      </form>

      {status && <p className="status" role="status">{status}</p>}

      <section className="summary">
        <article className="card">
          <span>Total expenses</span>
          <strong>{formatMoney(total)}</strong>
        </article>

        <article className="card">
          <span>Number of expenses</span>
          <strong>{expenses.length}</strong>
        </article>

        <article className="card">
          <span>Average expense</span>
          <strong>
            {formatMoney(expenses.length ? total / expenses.length : 0)}
          </strong>
        </article>
      </section>

      <section className="charts">
        <article className="panel">
          <h2>Category Totals</h2>
          {expenses.length ? (
            <Doughnut data={categoryChartData} />
          ) : (
            <p>Add expenses to see the chart.</p>
          )}
        </article>

        <article className="panel">
          <h2>Category and Timeframe</h2>

          <label>
            Group by{" "}
            <select
              value={timeframe}
              onChange={(event) => setTimeframe(event.target.value)}
            >
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>

          <div className="chart-scroll">
            <div
              className="chart-inner"
              style={{ width: `${Math.max(600, timeframeChartData.labels.length * 70)}px` }}
            >
              <Bar
                data={timeframeChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { stacked: true },
                    y: {
                      stacked: true,
                      beginAtZero: true,
                      ticks: { callback: (value) => `$${value}` },
                    },
                  },
                }}
              />
            </div>
          </div>



        </article>
      </section>

      <section className="panel">
        <h2>Expenses</h2>

        <div className="file-actions">
          <button type="button" onClick={writeExpenses}>
            Write file
          </button>

          <label>
            Read file
            <input
              type="file"
              accept=".json,application/json"
              onChange={readExpenses}
            />
          </label>
        </div>

        {fileStatus && <p role="status">{fileStatus}</p>}


        <div className="filters">
          <input
            type="search"
            placeholder="Search descriptions"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={monthFilter}
            onChange={(event) => setMonthFilter(event.target.value)}
            aria-label="Filter by month"
          />
        </div>

        {filteredExpenses.length ? (
          <ul className="expense-list">
            {filteredExpenses.map((expense, index) => (
              <li key={expense.id ?? `${expense.date}-${expense.description}-${index}`}>
                <div>
                  <span>{expense.description}</span>
                  <small>
                    {expense.category} · {expense.date || "No date"}
                  </small>
                </div>
                <strong>{formatMoney(expense.amount)}</strong>
                <button className="delete-button" type="button" onClick={() => deleteExpense(expense.id)}>
                  Delete
                </button>

              </li>
            ))}
          </ul>
        ) : (
          <p>No matching expenses.</p>
        )}
      </section>
    </main>
  );
}

export default App;

