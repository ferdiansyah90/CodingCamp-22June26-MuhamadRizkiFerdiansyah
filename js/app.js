// ── CONSTANTS ──────────────────────────────────────────────────────────────

const STORAGE_KEY_TRANSACTIONS = 'expense_transactions';
const STORAGE_KEY_THEME        = 'expense_theme';

const CATEGORIES = ['Food', 'Transport', 'Fun'];

const SORT_OPTIONS = {
  default:     'default',
  amountHigh:  'amount-high',
  amountLow:   'amount-low',
  categoryAz:  'category-az',
};

const CATEGORY_COLORS = {
  Food:      { bg: '#ff6b6b', border: '#e05555' },
  Transport: { bg: '#4ecdc4', border: '#3ab8af' },
  Fun:       { bg: '#ffd93d', border: '#e6c235' },
};

// ── STATE ───────────────────────────────────────────────────────────────────

const state = {
  /** @type {import('./app').Transaction[]} */
  transactions: [],

  /** @type {'dark' | 'light'} */
  theme: 'light',

  /** @type {'default' | 'amount-high' | 'amount-low' | 'category-az'} */
  sortOption: 'default',

  /** @type {number} — full year, e.g. 2025 */
  currentYear: new Date().getFullYear(),

  /** @type {number} — 0-indexed month (0 = January) */
  currentMonth: new Date().getMonth(),

  /** @type {Chart | null} — Chart.js instance */
  chartInstance: null,

  /** @type {boolean} — false if LocalStorage throws on probe */
  localStorageAvailable: true,
};

/** @type {boolean} — set to true if corrupt JSON is found in LocalStorage on load */
let corruptDataDetected = false;

// ── STORAGE LAYER ────────────────────────────────────────────────────────────

/**
 * Probe whether LocalStorage is available and writable.
 * @returns {boolean}
 */
function probeLocalStorage() {
  try {
    localStorage.setItem('__probe__', '1');
    localStorage.removeItem('__probe__');
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Load transactions from LocalStorage.
 * Returns a parsed array if valid, or [] if the data is missing, malformed,
 * or not an array (and sets corruptDataDetected = true in the failure case).
 * @returns {Array}
 */
function loadFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY_TRANSACTIONS));
    if (Array.isArray(parsed)) {
      return parsed;
    }
    // Non-null but not an array counts as corrupt
    if (parsed !== null) {
      corruptDataDetected = true;
    }
    return [];
  } catch (e) {
    corruptDataDetected = true;
    return [];
  }
}

/**
 * Persist the transactions array to LocalStorage.
 * Silently skips if LocalStorage is unavailable.
 * @param {Array} transactions
 */
function saveToStorage(transactions) {
  if (!state.localStorageAvailable) return;
  localStorage.setItem(STORAGE_KEY_TRANSACTIONS, JSON.stringify(transactions));
}

/**
 * Read the persisted theme preference from LocalStorage.
 * Returns "dark" or "light"; falls back to "light" for any other value.
 * @returns {'dark' | 'light'}
 */
function loadThemeFromStorage() {
  const value = localStorage.getItem(STORAGE_KEY_THEME);
  return (value === 'dark' || value === 'light') ? value : 'light';
}

/**
 * Persist the theme preference to LocalStorage.
 * Silently skips if LocalStorage is unavailable.
 * @param {'dark' | 'light'} theme
 */
function saveThemeToStorage(theme) {
  if (!state.localStorageAvailable) return;
  localStorage.setItem(STORAGE_KEY_THEME, theme);
}

// ── BUSINESS LOGIC ──────────────────────────────────────────────────────────

/**
 * Generate a UUID v4 string.
 * Uses crypto.randomUUID() when available; falls back to Math.random()-based
 * hex concatenation producing the same xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx format.
 * @returns {string}
 */
function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback: RFC 4122 v4 UUID via Math.random()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Validate the transaction form inputs.
 * @param {string} name     — raw value from the item-name field
 * @param {string} amount   — raw value from the amount field
 * @param {string} category — raw value from the category select
 * @returns {Object} An error map: keys are field names, values are error strings.
 *                   Returns an empty object {} when all inputs are valid.
 */
function validateForm(name, amount, category) {
  const errors = {};

  // ── name ──────────────────────────────────────────────────────────────────
  const trimmedName = (name ?? '').trim();
  if (trimmedName.length === 0) {
    errors.name = 'Item name is required';
  } else if (trimmedName.length > 100) {
    errors.name = 'Item name must be 100 characters or less';
  }

  // ── amount ────────────────────────────────────────────────────────────────
  const parsedAmount = parseFloat(amount);
  if (!isFinite(parsedAmount) || parsedAmount < 0.01 || parsedAmount > 999999999.99) {
    errors.amount = 'Amount must be between 0.01 and 999,999,999.99';
  }

  // ── category ──────────────────────────────────────────────────────────────
  if (!CATEGORIES.includes(category)) {
    errors.category = 'Please select a valid category';
  }

  return errors;
}

/**
 * Compute the total balance as the sum of all transaction amounts.
 * Returns 0 for an empty array.
 * @param {Array} transactions
 * @returns {number}
 */
function computeBalance(transactions) {
  return transactions.reduce((sum, tx) => sum + tx.amount, 0);
}

/**
 * Compute the total amount spent per category.
 * Only categories with a positive total are included in the returned object.
 * @param {Array} transactions
 * @returns {Object} e.g. { Food: 45.00, Transport: 20.00 }
 */
function computeCategoryTotals(transactions) {
  const totals = {};
  for (const tx of transactions) {
    totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
  }
  // Remove any category whose total is not positive
  const result = {};
  for (const category of Object.keys(totals)) {
    if (totals[category] > 0) {
      result[category] = totals[category];
    }
  }
  return result;
}

/**
 * Compute the monthly summary for a given year and 0-indexed month.
 * Filters transactions whose createdAt date matches the year and month,
 * then returns totals and a per-category breakdown.
 * @param {Array} transactions
 * @param {number} year  — full year, e.g. 2025
 * @param {number} month — 0-indexed month (0 = January)
 * @returns {{ totalIncome: number, totalExpenses: number, remaining: number, breakdown: Object }}
 */
function computeMonthlySummary(transactions, year, month) {
  const filtered = transactions.filter((tx) => {
    const date = new Date(tx.createdAt);
    return date.getFullYear() === year && date.getMonth() === month;
  });

  // All amounts are expenses — no income tracking in this app
  const totalIncome   = 0;
  const totalExpenses = filtered.reduce((sum, tx) => sum + tx.amount, 0);
  const remaining     = totalIncome - totalExpenses;

  // Per-category breakdown (only categories with amount > 0)
  const breakdown = {};
  for (const tx of filtered) {
    breakdown[tx.category] = (breakdown[tx.category] || 0) + tx.amount;
  }
  const filteredBreakdown = {};
  for (const category of Object.keys(breakdown)) {
    if (breakdown[category] > 0) {
      filteredBreakdown[category] = breakdown[category];
    }
  }

  return {
    totalIncome,
    totalExpenses,
    remaining,
    breakdown: filteredBreakdown,
  };
}

/**
 * Return a sorted copy of the transactions array without mutating the input.
 *
 * Sort modes:
 *   "default"      — original insertion order (copy as-is)
 *   "amount-high"  — descending by amount; tie-break: later createdAt first
 *   "amount-low"   — ascending by amount;  tie-break: later createdAt first
 *   "category-az"  — alphabetical by category; within same category, later createdAt first
 *
 * @param {Array}  transactions — source array (never mutated)
 * @param {string} option       — one of SORT_OPTIONS values
 * @returns {Array} a new sorted array
 */
function sortTransactions(transactions, option) {
  const copy = [...transactions];

  switch (option) {
    case SORT_OPTIONS.amountHigh: // 'amount-high'
      return copy.sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount;
        // Tie-break: later createdAt comes first (descending)
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

    case SORT_OPTIONS.amountLow: // 'amount-low'
      return copy.sort((a, b) => {
        if (a.amount !== b.amount) return a.amount - b.amount;
        // Tie-break: later createdAt comes first (descending)
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

    case SORT_OPTIONS.categoryAz: // 'category-az'
      return copy.sort((a, b) => {
        if (a.category !== b.category) {
          return a.category.localeCompare(b.category);
        }
        // Within same category: later createdAt comes first (descending)
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

    case SORT_OPTIONS.default: // 'default'
    default:
      // Return the copy in its original insertion order
      return copy;
  }
}

/**
 * Add a new transaction after validating the inputs.
 *
 * If validation fails, returns the error map from validateForm() without
 * mutating state or touching LocalStorage.
 *
 * On success:
 *   - Creates a Transaction object with a fresh UUID and the current timestamp
 *   - Pushes it onto state.transactions
 *   - Persists the updated array via saveToStorage()
 *   - Returns the newly created Transaction
 *
 * @param {string} name     — raw value from the item-name field
 * @param {string} amount   — raw value from the amount field
 * @param {string} category — selected category value
 * @returns {Object} The new Transaction object on success, or the error map on failure
 */
function addTransaction(name, amount, category) {
  const errors = validateForm(name, amount, category);
  if (Object.keys(errors).length > 0) {
    return errors;
  }

  const transaction = {
    id:        generateUUID(),
    name:      name.trim(),
    amount:    parseFloat(amount),
    category,
    createdAt: new Date().toISOString(),
  };

  state.transactions.push(transaction);
  saveToStorage(state.transactions);

  return transaction;
}

/**
 * Delete a transaction by its id.
 *
 * Filters state.transactions to remove the entry whose id matches,
 * then persists the updated array via saveToStorage().
 *
 * If no transaction with the given id exists, the call is a no-op.
 *
 * @param {string} id — UUID of the transaction to remove
 */
function deleteTransaction(id) {
  state.transactions = state.transactions.filter(tx => tx.id !== id);
  saveToStorage(state.transactions);
}

// ── DOM HELPERS ─────────────────────────────────────────────────────────────

/**
 * Shorthand for document.querySelector.
 * @param {string} selector
 * @returns {Element|null}
 */
function $(selector) {
  return document.querySelector(selector);
}

/**
 * Display an inline validation error for a specific field.
 * Sets the text of the #${fieldId}-error span and marks the input as invalid.
 * @param {string} fieldId — the id of the input element (without the '#')
 * @param {string} msg     — the error message to display
 */
function showFieldError(fieldId, msg) {
  document.querySelector(`#${fieldId}-error`).textContent = msg;
  document.querySelector(`#${fieldId}`).classList.add('is-invalid');
}

/**
 * Clear all inline field errors.
 * Empties every .field-error span and removes the is-invalid class from all
 * inputs and selects.
 */
function clearFieldErrors() {
  document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
  document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
}

/**
 * Show the global message bar with the given text and type.
 * @param {string} msg         — the message to display
 * @param {'error'|'success'} type — CSS class to apply for styling
 */
function showGlobalMessage(msg, type) {
  const el = document.querySelector('#global-message');
  el.textContent = msg;
  el.classList.add(type);
  el.removeAttribute('hidden');
}

/**
 * Hide and clear the global message bar.
 * Removes the hidden attribute, clears text, and strips error/success classes.
 */
function clearGlobalMessage() {
  const el = document.querySelector('#global-message');
  el.setAttribute('hidden', '');
  el.textContent = '';
  el.classList.remove('error', 'success');
}

/**
 * Format a numeric amount to a 2-decimal-place string.
 * @param {number} amount
 * @returns {string} e.g. "12.50"
 */
function formatCurrency(amount) {
    const value = Number(amount) || 0;

    return value < 0
        ? `-$${Math.abs(value).toFixed(2)}`
        : `$${value.toFixed(2)}`;
}

/**
 * Format an ISO 8601 date string to a human-readable locale date string.
 * @param {string} isoString — e.g. "2025-06-22T10:30:00.000Z"
 * @returns {string} e.g. "6/22/2025" (locale-dependent)
 */
function formatDate(isoString) {
  return new Date(isoString).toLocaleDateString();
}

// ── RENDER LAYER ────────────────────────────────────────────────────────────

/**
 * Render the total balance to the #balance-display element.
 * Reads from state.transactions, computes the balance, and formats it.
 */
function renderBalance() {
    const balance = computeBalance(state.transactions);
    $('#balance-display').textContent = formatCurrency(balance);
}

/**
 * Render the transaction list to #transaction-list.
 * Shows #empty-state when there are no transactions;
 * otherwise hides it and builds <li> elements for each sorted transaction.
 * The sort control (#sort-select) always remains visible regardless of list state.
 */
function renderTransactionList() {
  const sorted = sortTransactions(state.transactions, state.sortOption);
  const list   = $('#transaction-list');
  const empty  = $('#empty-state');

  if (sorted.length === 0) {
    empty.removeAttribute('hidden');
    list.innerHTML = '';
    return;
  }

  empty.setAttribute('hidden', '');
  list.innerHTML = sorted.map(tx => `
    <li class="transaction-item" data-id="${tx.id}">
      <span class="transaction-name">${tx.name}</span>
      <span class="transaction-category category--${tx.category.toLowerCase()}">${tx.category}</span>
      <span class="transaction-amount">${formatCurrency(tx.amount)}</span>
      <button class="btn btn--delete" aria-label="Delete ${tx.name} transaction">&times;</button>
    </li>
  `).join('');
}

// ── RENDER: SORT CONTROL & THEME ────────────────────────────────────────────

/**
 * Sync the #sort-select value to reflect state.sortOption.
 * The sort control is always visible regardless of list length.
 */
function renderSortControl() {
  $('#sort-select').value = state.sortOption;
}

/**
 * Apply a theme to the document root and update the toggle button.
 * @param {'light'|'dark'} theme
 */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = $('#theme-toggle');
  if (theme === 'dark') {
    btn.textContent = '☀️';
    btn.setAttribute('aria-label', 'Switch to light mode');
  } else {
    btn.textContent = '🌙';
    btn.setAttribute('aria-label', 'Switch to dark mode');
  }
}

// ── CHART HELPERS ────────────────────────────────────────────────────────────

/**
 * Returns true when Chart.js is available on the global scope.
 * @returns {boolean}
 */
function isChartJsLoaded() {
  return typeof Chart !== 'undefined';
}

/**
 * Build the data object for Chart.js from a categoryTotals map.
 * Only includes categories that exist in CATEGORIES and have a non-zero total.
 * @param {Object} categoryTotals — e.g. { Food: 45, Transport: 20 }
 * @returns {{ labels: string[], data: number[], backgroundColor: string[], borderColor: string[] }}
 */
function buildChartData(categoryTotals) {
  const labels = [];
  const data = [];
  const backgroundColor = [];
  const borderColor = [];

  for (const cat of CATEGORIES) {
    const total = categoryTotals[cat];
    if (total && total > 0) {
      labels.push(cat);
      data.push(total);
      backgroundColor.push(CATEGORY_COLORS[cat].bg);
      borderColor.push(CATEGORY_COLORS[cat].border);
    }
  }

  return { labels, data, backgroundColor, borderColor };
}

/**
 * Create a new Chart.js pie chart on the given canvas and assign it to
 * state.chartInstance.
 * @param {HTMLCanvasElement} canvas
 * @param {Object} categoryTotals
 */
function initChart(canvas, categoryTotals) {
  const { labels, data, backgroundColor, borderColor } = buildChartData(categoryTotals);
  state.chartInstance = new Chart(canvas.getContext('2d'), {
    type: 'pie',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor,
        borderColor,
        borderWidth: 2,
      }],
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label(context) {
              const total = context.dataset.data.reduce((s, v) => s + v, 0);
              const pct   = total > 0 ? ((context.parsed / total) * 100).toFixed(1) : 0;
              return ` $${context.parsed.toFixed(2)} (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

/**
 * Push new data into an existing chart instance and refresh it.
 * @param {Object} categoryTotals
 */
function updateChart(categoryTotals) {
  const { labels, data, backgroundColor, borderColor } = buildChartData(categoryTotals);
  state.chartInstance.data.labels = labels;
  state.chartInstance.data.datasets[0].data = data;
  state.chartInstance.data.datasets[0].backgroundColor = backgroundColor;
  state.chartInstance.data.datasets[0].borderColor = borderColor;
  state.chartInstance.update();
}

/**
 * Destroy the current Chart.js instance and null out the reference.
 */
function destroyChart() {
  if (state.chartInstance) {
    state.chartInstance.destroy();
    state.chartInstance = null;
  }
}

/**
 * Render (or update) the spending pie chart.
 * Handles: Chart.js not loaded, empty data, and existing-vs-new instance.
 */
function renderChart() {
  const canvas       = $('#spending-chart');
  const emptyState   = $('#chart-empty-state');
  const cdnError     = $('#chart-cdn-error');

  // Guard: Chart.js CDN failed to load
  if (!isChartJsLoaded()) {
    canvas.setAttribute('hidden', '');
    emptyState.setAttribute('hidden', '');
    cdnError.removeAttribute('hidden');
    return;
  }

  const categoryTotals = computeCategoryTotals(state.transactions);
  const hasData = Object.keys(categoryTotals).length > 0;

  if (!hasData) {
    destroyChart();
    canvas.setAttribute('hidden', '');
    cdnError.setAttribute('hidden', '');
    emptyState.removeAttribute('hidden');
    return;
  }

  // We have data — show canvas, hide empty states
  canvas.removeAttribute('hidden');
  emptyState.setAttribute('hidden', '');
  cdnError.setAttribute('hidden', '');

  if (state.chartInstance === null) {
    initChart(canvas, categoryTotals);
  } else {
    updateChart(categoryTotals);
  }
}

// ── MONTHLY SUMMARY ──────────────────────────────────────────────────────────

/**
 * Render the monthly summary panel for state.currentYear / state.currentMonth.
 * Updates the month label, totals, category breakdown table, and nav button states.
 */
function renderMonthlySummary() {
  const { totalIncome, totalExpenses, remaining, breakdown } =
    computeMonthlySummary(state.transactions, state.currentYear, state.currentMonth);

  // ── Month label ───────────────────────────────────────────────────────────
  const label = new Date(state.currentYear, state.currentMonth, 1)
    .toLocaleString('default', { month: 'long', year: 'numeric' });
  $('#month-label').textContent = label;

  // ── Totals ────────────────────────────────────────────────────────────────
  $('#summary-income').textContent   = formatCurrency(totalIncome);
  $('#summary-expenses').textContent = formatCurrency(totalExpenses);
  $('#summary-remaining').textContent = formatCurrency(remaining);

  // ── Category table ────────────────────────────────────────────────────────
  const table      = $('#summary-category-table');
  const tbody      = $('#summary-category-body');
  const emptyState = $('#summary-empty-state');
  const categories = Object.keys(breakdown);

  if (categories.length === 0) {
    table.setAttribute('hidden', '');
    emptyState.removeAttribute('hidden');
  } else {
    emptyState.setAttribute('hidden', '');
    tbody.innerHTML = categories.map(cat =>
      `<tr>
        <td>${cat}</td>
        <td>${formatCurrency(breakdown[cat])}</td>
      </tr>`
    ).join('');
    table.removeAttribute('hidden');
  }

  // ── Navigation button states ──────────────────────────────────────────────
  const now = new Date();
  const nowYear  = now.getFullYear();
  const nowMonth = now.getMonth();

  // Disable next-month when already at the current calendar month
  const atCurrentMonth = (
    state.currentYear === nowYear && state.currentMonth === nowMonth
  );
  $('#next-month').disabled = atCurrentMonth;

  // Disable prev-month when at or before the earliest transaction month
  let disablePrev = false;
  if (state.transactions.length > 0) {
    const earliest = state.transactions.reduce((min, tx) =>
      tx.createdAt < min ? tx.createdAt : min,
      state.transactions[0].createdAt
    );
    const earliestDate = new Date(earliest);
    const earliestYear  = earliestDate.getFullYear();
    const earliestMonth = earliestDate.getMonth();

    disablePrev = (
      state.currentYear < earliestYear ||
      (state.currentYear === earliestYear && state.currentMonth <= earliestMonth)
    );
  }
  $('#prev-month').disabled = disablePrev;
}

// ── MASTER RENDER ────────────────────────────────────────────────────────────

/**
 * Full re-render of all UI regions. Call after any state mutation.
 */
function render() {
  renderBalance();
  renderTransactionList();
  renderChart();
  renderMonthlySummary();
  renderSortControl();
}

// ── BOOTSTRAP ────────────────────────────────────────────────────────────────

/**
 * Wire all DOM event listeners. Called once from init().
 */
function attachEventListeners() {
  // ── Form submit ───────────────────────────────────────────────────────────
  $('#transaction-form').addEventListener('submit', function (e) {
    e.preventDefault();
    clearFieldErrors();
    clearGlobalMessage();

    const name     = $('#item-name').value;
    const amount   = $('#amount').value;
    const category = $('#category').value;

    // Client-side validation
    const errors = validateForm(name, amount, category);
    if (Object.keys(errors).length > 0) {
      if (errors.name)     showFieldError('item-name', errors.name);
      if (errors.amount)   showFieldError('amount', errors.amount);
      if (errors.category) showFieldError('category', errors.category);
      return;
    }

    // Attempt to add
    const result = addTransaction(name, amount, category);

    // addTransaction returns error map on failure, Transaction object on success
    if (result && result.id) {
      // Success
      if (!state.localStorageAvailable) {
        showGlobalMessage(
          'Transaction added (in memory only) — LocalStorage is unavailable. Data will be lost on page close.',
          'error'
        );
        // Do NOT reset the form when storage is unavailable (Req 1.6)
      } else {
        // Reset form only on a clean save
        $('#item-name').value = '';
        $('#amount').value    = '';
        $('#category').value  = 'Food';
      }
      render();
    } else {
      // Validation errors returned from addTransaction (shouldn't normally reach here
      // because we validate above, but handle defensively)
      if (result.name)     showFieldError('item-name', result.name);
      if (result.amount)   showFieldError('amount', result.amount);
      if (result.category) showFieldError('category', result.category);
    }
  });

  // ── Delete (event delegation on the list) ─────────────────────────────────
  $('#transaction-list').addEventListener('click', function (e) {
    if (!e.target.classList.contains('btn--delete')) return;
    const item = e.target.closest('[data-id]');
    if (!item) return;
    deleteTransaction(item.dataset.id);
    render();
  });

  // ── Sort ──────────────────────────────────────────────────────────────────
  $('#sort-select').addEventListener('change', function (e) {
    state.sortOption = e.target.value;
    renderTransactionList();
  });

  // ── Theme toggle ──────────────────────────────────────────────────────────
  $('#theme-toggle').addEventListener('click', function () {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.theme);
    saveThemeToStorage(state.theme);
  });

  // ── Prev month ────────────────────────────────────────────────────────────
  $('#prev-month').addEventListener('click', function () {
    state.currentMonth--;
    if (state.currentMonth < 0) {
      state.currentMonth = 11;
      state.currentYear--;
    }
    renderMonthlySummary();
  });

  // ── Next month ────────────────────────────────────────────────────────────
  $('#next-month').addEventListener('click', function () {
    state.currentMonth++;
    if (state.currentMonth > 11) {
      state.currentMonth = 0;
      state.currentYear++;
    }
    renderMonthlySummary();
  });
}

/**
 * Application entry point. Bootstraps storage, theme, data, and UI.
 */
function init() {
  // ── LocalStorage availability ─────────────────────────────────────────────
  state.localStorageAvailable = probeLocalStorage();
  if (!state.localStorageAvailable) {
    // Will be shown after render() sets up the DOM below, but we queue it
    // via a flag so we can call showGlobalMessage after attachEventListeners
  }

  // ── Theme ─────────────────────────────────────────────────────────────────
  state.theme = loadThemeFromStorage();
  applyTheme(state.theme);

  // ── Transactions ──────────────────────────────────────────────────────────
  corruptDataDetected = false;  // reset before load
  state.transactions  = loadFromStorage();

  // ── First render ──────────────────────────────────────────────────────────
  render();

  // ── Event listeners ───────────────────────────────────────────────────────
  attachEventListeners();

  // ── Post-render messages ──────────────────────────────────────────────────
  if (!state.localStorageAvailable) {
    showGlobalMessage(
      'Data cannot be saved — LocalStorage is unavailable. Changes will be lost when you close this page.',
      'error'
    );
  } else if (corruptDataDetected) {
    showGlobalMessage(
      'Some saved data was unreadable and has been cleared. Your transaction history may be incomplete.',
      'error'
    );
  }
}

// ── ENTRY POINT ───────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
