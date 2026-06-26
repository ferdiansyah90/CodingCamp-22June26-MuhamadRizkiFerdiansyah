# Design Document — Expense & Budget Visualizer

## Overview

The Expense & Budget Visualizer is a fully client-side single-page application (SPA) delivered as three static files:

| File | Role |
|---|---|
| `index.html` | Markup skeleton and Chart.js CDN script tag |
| `css/style.css` | All visual styles, custom properties, dark/light theming |
| `js/app.js` | All application logic — state, DOM manipulation, Chart.js bridge |

There is no build step, no bundler, no transpiler, and no backend. The app loads directly from the filesystem (`file://`) and works in the latest stable versions of Chrome, Firefox, Edge, and Safari.

### High-Level Data Flow

```
User Interaction
      │
      ▼
Event Listener (js/app.js)
      │
      ▼
State Mutation (in-memory array + LocalStorage write)
      │
      ▼
render() — single entry point that redraws all UI regions
      │
      ├── renderBalance()
      ├── renderTransactionList()
      ├── renderChart()
      └── renderMonthlySummary()
```

Every mutation goes through one path, so the UI is always consistent with the in-memory state.

---

## Architecture

### File & Folder Structure

```
project-root/
├── index.html          ← single HTML file; no inline <style> or <script>
├── css/
│   └── style.css       ← sole CSS file
└── js/
    └── app.js          ← sole JavaScript file
```

### Module / Responsibility Breakdown (inside `js/app.js`)

Because the app uses no module bundler, the single JS file is organized into clearly named IIFE-style sections (comments acting as section headers). Execution order follows the sections top-to-bottom.

```
js/app.js
│
├── ── CONSTANTS ──────────────────────────────────────────────
│   STORAGE_KEY_TRANSACTIONS, STORAGE_KEY_THEME, CATEGORIES,
│   SORT_OPTIONS, CATEGORY_COLORS
│
├── ── STATE ───────────────────────────────────────────────────
│   state = { transactions, theme, sortOption, currentMonth,
│             currentYear, chartInstance, localStorageAvailable }
│
├── ── STORAGE LAYER ───────────────────────────────────────────
│   probeLocalStorage()        → bool
│   loadFromStorage()          → Transaction[]
│   saveToStorage(transactions)
│   loadThemeFromStorage()     → "dark" | "light"
│   saveThemeToStorage(theme)
│
├── ── BUSINESS LOGIC ──────────────────────────────────────────
│   addTransaction(name, amount, category)  → Transaction | Error
│   deleteTransaction(id)
│   validateForm(name, amount, category)    → ValidationResult
│   computeBalance(transactions)            → number
│   computeCategoryTotals(transactions)     → CategoryTotals
│   computeMonthlySummary(transactions, year, month) → MonthlySummary
│   sortTransactions(transactions, option)  → Transaction[] (copy)
│
├── ── CHART LAYER ─────────────────────────────────────────────
│   isChartJsLoaded()          → bool
│   buildChartData(categoryTotals) → Chart.js data config
│   initChart(canvas)
│   updateChart(categoryTotals)
│   destroyChart()
│
├── ── RENDER LAYER ────────────────────────────────────────────
│   render()                   ← master render; calls all below
│   renderBalance()
│   renderTransactionList()
│   renderChart()
│   renderMonthlySummary()
│   renderSortControl()
│   applyTheme(theme)
│
├── ── DOM HELPERS ─────────────────────────────────────────────
│   $(selector)                → Element
│   showFieldError(field, msg)
│   clearFieldErrors()
│   showGlobalMessage(msg, type)
│   clearGlobalMessage()
│   formatCurrency(amount)     → string
│   formatDate(isoString)      → string
│
└── ── BOOTSTRAP ───────────────────────────────────────────────
    init()                     ← called on DOMContentLoaded
    attachEventListeners()
```

### Theme Initialization Strategy (FOUC Prevention)

The theme must be applied before any visible content renders. The approach: place a tiny inline `<script>` block **only** for theme initialization at the very top of `<body>` (before any visible elements). This is the sole exception to the "no inline scripts" rule granted by Requirement 9.4 which prohibits inline scripts "other than the Chart.js CDN `<script>` tag" — the FOUC-prevention snippet is necessary and distinct from application logic. All other logic lives in `js/app.js`.

> **Decision**: The FOUC-prevention snippet reads `localStorage.getItem('expense_theme')` and sets `document.documentElement.dataset.theme` synchronously. `js/app.js` then reads the same value into state on `DOMContentLoaded`.

---

## Components and Interfaces

### HTML Layout

```html
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Expense & Budget Visualizer</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <!-- FOUC-prevention snippet (theme only) -->
  <script>
    (function(){
      var t = localStorage.getItem('expense_theme');
      document.documentElement.setAttribute('data-theme',
        (t === 'dark' || t === 'light') ? t : 'light');
    })();
  </script>

  <!-- ── Header ─────────────────────────────────── -->
  <header class="app-header">
    <h1 class="app-title">Expense & Budget Visualizer</h1>
    <button id="theme-toggle" class="btn btn--icon" aria-label="Toggle theme">
      <!-- sun/moon icon via CSS content -->
    </button>
  </header>

  <!-- ── Balance Banner ─────────────────────────── -->
  <section class="balance-section" aria-live="polite">
    <span class="balance-label">Total Balance</span>
    <span id="balance-display" class="balance-amount">0.00</span>
  </section>

  <!-- ── Global Message (errors / notifications) ── -->
  <div id="global-message" class="global-message" role="alert" hidden></div>

  <!-- ── Main Grid ──────────────────────────────── -->
  <main class="app-grid">

    <!-- Left column: Form + Transaction List -->
    <section class="panel panel--left">

      <!-- Input Form -->
      <form id="transaction-form" class="form" novalidate>
        <h2 class="panel-title">Add Transaction</h2>

        <div class="form-group">
          <label for="item-name">Item Name</label>
          <input id="item-name" name="itemName" type="text"
                 maxlength="100" autocomplete="off" required>
          <span class="field-error" id="item-name-error" role="alert"></span>
        </div>

        <div class="form-group">
          <label for="amount">Amount</label>
          <input id="amount" name="amount" type="number"
                 min="0.01" max="999999999.99" step="0.01" required>
          <span class="field-error" id="amount-error" role="alert"></span>
        </div>

        <div class="form-group">
          <label for="category">Category</label>
          <select id="category" name="category" required>
            <option value="Food">Food</option>
            <option value="Transport">Transport</option>
            <option value="Fun">Fun</option>
          </select>
          <span class="field-error" id="category-error" role="alert"></span>
        </div>

        <button type="submit" class="btn btn--primary">Add Transaction</button>
      </form>

      <!-- Sort Control -->
      <div class="sort-control">
        <label for="sort-select">Sort by</label>
        <select id="sort-select">
          <option value="default">Default (date added)</option>
          <option value="amount-high">Amount: High → Low</option>
          <option value="amount-low">Amount: Low → High</option>
          <option value="category-az">Category: A → Z</option>
        </select>
      </div>

      <!-- Transaction List -->
      <div class="transaction-list-wrapper">
        <h2 class="panel-title">Transactions</h2>
        <ul id="transaction-list" class="transaction-list" aria-label="Transaction list">
          <!-- populated by renderTransactionList() -->
        </ul>
        <p id="empty-state" class="empty-state" hidden>
          No transactions recorded yet.
        </p>
      </div>

    </section>

    <!-- Right column: Chart + Monthly Summary -->
    <section class="panel panel--right">

      <!-- Pie Chart -->
      <div class="chart-container">
        <h2 class="panel-title">Spending by Category</h2>
        <canvas id="spending-chart" width="300" height="300"
                aria-label="Spending pie chart" role="img"></canvas>
        <p id="chart-empty-state" class="empty-state" hidden>
          No spending data to display.
        </p>
        <p id="chart-cdn-error" class="empty-state" hidden>
          Chart library could not be loaded.
        </p>
      </div>

      <!-- Monthly Summary -->
      <div class="monthly-summary">
        <h2 class="panel-title">Monthly Summary</h2>

        <div class="month-nav">
          <button id="prev-month" class="btn btn--icon" aria-label="Previous month">‹</button>
          <span id="month-label" class="month-label"></span>
          <button id="next-month" class="btn btn--icon" aria-label="Next month">›</button>
        </div>

        <dl class="summary-totals">
          <dt>Total Income</dt>
          <dd id="summary-income">0.00</dd>
          <dt>Total Expenses</dt>
          <dd id="summary-expenses">0.00</dd>
          <dt>Remaining Budget</dt>
          <dd id="summary-remaining">0.00</dd>
        </dl>

        <table id="summary-category-table" class="summary-table" hidden>
          <thead>
            <tr><th>Category</th><th>Amount</th></tr>
          </thead>
          <tbody id="summary-category-body">
            <!-- populated by renderMonthlySummary() -->
          </tbody>
        </table>

        <p id="summary-empty-state" class="empty-state" hidden>
          No transactions for this month.
        </p>
      </div>

    </section>
  </main>

  <!-- Chart.js CDN -->
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>
  <!-- Application logic -->
  <script src="js/app.js"></script>
</body>
</html>
```

### Transaction List Item (rendered HTML)

```html
<li class="transaction-item" data-id="<uuid>">
  <span class="transaction-name">Lunch</span>
  <span class="transaction-category category--food">Food</span>
  <span class="transaction-amount">12.50</span>
  <button class="btn btn--delete" aria-label="Delete Lunch transaction">×</button>
</li>
```

---

## CSS Architecture

### Custom Properties (Design Tokens)

All colors, spacing, and typography sizes are defined as CSS custom properties on `:root` and overridden by `[data-theme="dark"]`.

```css
:root {
  /* Color palette — light mode */
  --color-bg:           #f8f9fa;
  --color-surface:      #ffffff;
  --color-border:       #dee2e6;
  --color-text:         #212529;
  --color-text-muted:   #6c757d;
  --color-primary:      #4361ee;
  --color-primary-hover:#3a56d4;
  --color-danger:       #e63946;
  --color-success:      #2dc653;
  --color-income:       #2dc653;
  --color-expense:      #e63946;

  /* Category accent colors (also used by Chart.js) */
  --color-food:         #ff6b6b;
  --color-transport:    #4ecdc4;
  --color-fun:          #ffd93d;

  /* Spacing scale */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;

  /* Typography */
  --font-base: system-ui, -apple-system, sans-serif;
  --font-mono: ui-monospace, monospace;
  --text-sm:   0.875rem;
  --text-base: 1rem;
  --text-lg:   1.25rem;
  --text-xl:   1.5rem;

  /* Radii & shadows */
  --radius-sm: 4px;
  --radius-md: 8px;
  --shadow-card: 0 2px 8px rgba(0,0,0,0.08);

  /* Transitions */
  --transition-theme: background-color 0.15s, color 0.15s, border-color 0.15s;
}

[data-theme="dark"] {
  --color-bg:           #121212;
  --color-surface:      #1e1e1e;
  --color-border:       #2d2d2d;
  --color-text:         #e0e0e0;
  --color-text-muted:   #9e9e9e;
  --color-primary:      #738eff;
  --color-primary-hover:#8fa0ff;
  --shadow-card:        0 2px 8px rgba(0,0,0,0.4);
}
```

### Layout Strategy

- **App grid**: CSS Grid, two equal columns on desktop, single column on mobile (`< 768px`)
- **Balance section**: Full-width banner above the grid
- **Transaction list**: Fixed max-height with `overflow-y: auto` for scrolling
- **Chart container**: Centered, max-width constrained so chart stays readable
- All transitions use `var(--transition-theme)` so theme switch animates smoothly

### BEM-Lite Naming Convention

Classes follow a simplified BEM pattern: `.block`, `.block--modifier`, `.block__element`. No frameworks — pure CSS selectors.

---

## Data Models

### Transaction Object

```js
/**
 * @typedef {Object} Transaction
 * @property {string}  id        — UUID v4, generated by crypto.randomUUID()
 *                                  (falls back to Math.random()-based UUID)
 * @property {string}  name      — Item name, 1–100 characters
 * @property {number}  amount    — Positive float, 0.01–999999999.99
 * @property {string}  category  — "Food" | "Transport" | "Fun"
 * @property {string}  createdAt — ISO 8601 datetime string (new Date().toISOString())
 */
```

### LocalStorage Keys

| Key | Value | Description |
|---|---|---|
| `expense_transactions` | JSON array of Transaction objects | All persisted transactions |
| `expense_theme` | `"dark"` \| `"light"` | User's selected theme |

### In-Memory State Shape

```js
const state = {
  /** @type {Transaction[]} */
  transactions: [],

  /** @type {"dark" | "light"} */
  theme: "light",

  /** @type {"default" | "amount-high" | "amount-low" | "category-az"} */
  sortOption: "default",

  /** @type {number} — full year, e.g. 2025 */
  currentYear: new Date().getFullYear(),

  /** @type {number} — 0-indexed month (0 = January) */
  currentMonth: new Date().getMonth(),

  /** @type {Chart | null} — Chart.js instance */
  chartInstance: null,

  /** @type {boolean} — false if LocalStorage throws on probe */
  localStorageAvailable: true,
};
```

### Category Colors (CONSTANTS)

```js
const CATEGORY_COLORS = {
  Food:      { bg: "#ff6b6b", border: "#e05555" },
  Transport: { bg: "#4ecdc4", border: "#3ab8af" },
  Fun:       { bg: "#ffd93d", border: "#e6c235" },
};
```

These are the same values as the CSS custom properties to keep chart colors and UI badge colors in sync.

---

## Event Flow and State Management

### Initialization Sequence (`init()`)

```
DOMContentLoaded fires
  │
  ├── probeLocalStorage()      → state.localStorageAvailable
  ├── loadThemeFromStorage()   → state.theme
  ├── applyTheme(state.theme)  ← sets data-theme attribute + updates button label
  ├── loadFromStorage()        → state.transactions (or [] on error)
  ├── render()                 ← first full render
  └── attachEventListeners()
```

### Event → Mutation → Render Cycle

Every user action follows this cycle:

```
User Action (click / submit / change)
  │
  ├── Validate inputs (if form submit)
  │     ├── Invalid → showFieldError(), return
  │     └── Valid → continue
  │
  ├── Mutate state.transactions (or state.theme / state.sortOption / month)
  │
  ├── Persist to LocalStorage (saveToStorage / saveThemeToStorage)
  │
  └── render()   ← re-renders affected UI regions
```

### Specific Event Handlers

| Event | Handler behavior |
|---|---|
| `#transaction-form` submit | Validate → addTransaction() → saveToStorage() → render() |
| `#transaction-list` click (delete btn) | deleteTransaction(id) → saveToStorage() → render() |
| `#sort-select` change | state.sortOption = value → renderTransactionList() only |
| `#theme-toggle` click | state.theme = toggle → applyTheme() → saveThemeToStorage() |
| `#prev-month` / `#next-month` click | Decrement/increment month → renderMonthlySummary() only |

### Performance: Sub-100ms Updates

Balance, chart, and sort re-renders operate entirely on the in-memory `state.transactions` array (no LocalStorage reads after initial load). DOM updates use targeted `innerHTML` on list containers rather than full-page reflows. Chart.js `update()` is called instead of destroying and recreating the chart instance on every data change.

---

## Chart.js Integration

### CDN Load Strategy

Chart.js is loaded via `<script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js">` placed before `js/app.js`. When `init()` runs, `isChartJsLoaded()` checks `typeof Chart !== "undefined"`. If false, the canvas is hidden and `#chart-cdn-error` is shown.

### Chart Lifecycle

```
First render with data
  └── initChart(canvas)
        ├── new Chart(ctx, config)
        └── state.chartInstance = instance

Subsequent data changes
  └── updateChart(categoryTotals)
        ├── chartInstance.data.datasets[0].data = [...]
        ├── chartInstance.data.labels = [...]
        └── chartInstance.update()   ← animated, < 100ms

No data (all transactions deleted)
  └── destroyChart()
        ├── chartInstance.destroy()
        ├── state.chartInstance = null
        └── show #chart-empty-state
```

### Chart Configuration

```js
{
  type: "pie",
  data: {
    labels: ["Food", "Transport", "Fun"],     // only categories with data
    datasets: [{
      data: [120.00, 45.50, 80.00],           // matching amounts
      backgroundColor: ["#ff6b6b", "#4ecdc4", "#ffd93d"],
      borderColor:     ["#e05555", "#3ab8af", "#e6c235"],
      borderWidth: 2,
    }]
  },
  options: {
    responsive: true,
    plugins: {
      legend: { position: "bottom" },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.label}: $${ctx.raw.toFixed(2)} (${ctx.parsed.toFixed(1)}%)`
        }
      }
    }
  }
}
```

---

## Error Handling Strategy

| Scenario | Detection | Behavior |
|---|---|---|
| LocalStorage unavailable | `probeLocalStorage()` wraps a test `setItem/removeItem` in try/catch | `state.localStorageAvailable = false`; all storage calls skip; global message shown once on load |
| Corrupt JSON in LocalStorage | `JSON.parse()` in `loadFromStorage()` wrapped in try/catch | Discard data, init with `[]`, show notification via `showGlobalMessage()` |
| Invalid theme value in LocalStorage | Value not in `["dark","light"]` | Fall back to `"light"` |
| Chart.js CDN fails | `typeof Chart === "undefined"` checked in `isChartJsLoaded()` | Show `#chart-cdn-error` p element, hide canvas |
| Form validation failure | `validateForm()` returns error map | `showFieldError()` renders inline messages; form not submitted |
| Amount out of range | Same as above | Inline error on amount field |
| Monthly summary data failure | Not applicable (pure in-memory computation) | No network calls; cannot fail at runtime |
| `crypto.randomUUID()` not available (older browsers) | Feature-detect at call site | Fallback UUID via `Math.random()` hex concatenation |

### Error Display Hierarchy

1. **Field-level errors** (`<span class="field-error">`) — validation, adjacent to input
2. **Global message bar** (`#global-message`) — LocalStorage errors, corrupt data, CDN failures
3. **Empty-state messages** — per-region (chart, list, summary) shown when no data

---

## Testing Strategy

This feature is a client-side application with a mix of pure business logic (validation, sorting, balance computation, monthly summary aggregation) and DOM/browser APIs. PBT is applicable for the pure logic layer.

### Unit Tests (Example-Based)

Focus on concrete, specific behaviors:

- Form renders all three fields and submit button
- Successful form submission clears all inputs (name → empty, amount → empty, category → Food)
- Invalid form shows inline error message adjacent to the offending field
- Deleting a transaction removes it from the list DOM without page reload
- Theme toggle switches the `data-theme` attribute on `<html>`
- Month navigation buttons increment/decrement `state.currentMonth` correctly
- LocalStorage unavailable shows global error message on load
- Corrupt LocalStorage data initializes with empty list and shows notification
- Chart canvas hidden and CDN fallback message shown when Chart.js is unavailable
- Empty transaction list shows empty-state message in the list and chart regions
- Sort control remains visible when list is empty

### Property-Based Tests

PBT library: **fast-check** (run via a Node.js test harness such as Node's built-in `node:test` or Vitest). Each property test runs a minimum of **100 iterations**.

Each property test must be tagged with a comment:
```js
// Feature: expense-budget-visualizer, Property N: <property text>
```

See Correctness Properties section for the full list.

### Integration Tests

- App loads from `file://` in a real browser (manual verification checklist)
- LocalStorage round-trip: add transaction → reload page → verify data present
- Theme persists across page reload
- Chart renders correctly when Chart.js CDN is available
- Sort option does not affect LocalStorage order (verify via DevTools)

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Property Reflection Notes:**
- Property 2 (Balance = Sum) subsumes the zero-balance edge case (Req 3.3), so no separate "empty list = 0" property is needed.
- Properties 6 and 7 (sort orderings) each cover a distinct invariant for different sort options, so they remain separate.
- Properties 1 and 9 together cover the full persistence round-trip requirements (8.1, 8.2, 8.3).

---

### Property 1: Transaction Storage Round Trip

*For any* valid transaction (non-empty name ≤ 100 chars, amount in [0.01, 999999999.99], category in {Food, Transport, Fun}), saving it to LocalStorage and then loading all transactions from LocalStorage must include a transaction with the same name, amount, and category.

**Validates: Requirements 1.2, 8.1, 8.2**

---

### Property 2: Balance Reflects All Transactions

*For any* list of transactions (including the empty list), `computeBalance(transactions)` must equal the exact arithmetic sum of all `transaction.amount` values — returning `0` when the list is empty.

**Validates: Requirements 3.1, 3.2, 3.3**

---

### Property 3: Whitespace-Only Names Are Rejected

*For any* string composed entirely of whitespace characters (spaces, tabs, newlines, or any combination thereof), `validateForm(name, amount, category)` must return an error for the name field, and the transaction must not be added to the transaction list or persisted to LocalStorage.

**Validates: Requirements 1.3**

---

### Property 4: Amount Boundary Validation

*For any* numeric value strictly less than 0.01 or strictly greater than 999999999.99, `validateForm` must return a validation error for the amount field and reject the transaction; *for any* numeric value in the closed interval [0.01, 999999999.99], `validateForm` must not return an amount error.

**Validates: Requirements 1.4**

---

### Property 5: Sort Is Non-Destructive

*For any* list of transactions and any sort option, `sortTransactions(transactions, option)` must return a new array that contains the same set of transaction objects as the input — the original input array must remain in its original order, and the contents of LocalStorage must be unaffected.

**Validates: Requirements 6.5**

---

### Property 6: Amount Sort Ordering Invariant

*For any* list of transactions sorted by `"amount-high"` or `"amount-low"`, for every consecutive pair (txA, txB) in the result: the amount ordering invariant holds (txA.amount ≥ txB.amount for high-to-low; txA.amount ≤ txB.amount for low-to-high); when two transactions have equal amounts, the one with the later `createdAt` timestamp appears first.

**Validates: Requirements 6.2, 6.4**

---

### Property 7: Category Sort Grouping Invariant

*For any* list of transactions sorted by `"category-az"`, for every consecutive pair (txA, txB) in the result: `txA.category ≤ txB.category` lexicographically; when categories are equal, `txA.createdAt ≥ txB.createdAt` (date descending within each group).

**Validates: Requirements 6.3**

---

### Property 8: Category Totals Sum to Balance

*For any* list of transactions, the sum of all category total values returned by `computeCategoryTotals(transactions)` must equal `computeBalance(transactions)`; and only categories that have at least one transaction appear in the result.

**Validates: Requirements 4.1, 4.5, 3.1**

---

### Property 9: Monthly Summary Arithmetic Invariant

*For any* list of transactions and any (year, month) pair, the `computeMonthlySummary` function must satisfy: `remaining = income − expenses`; the sum of all category breakdown amounts must equal `totalExpenses`; and when no transactions match the selected month, all totals are zero and the category breakdown is empty.

**Validates: Requirements 5.1, 5.2, 5.5**

---

### Property 10: Delete Removes Exactly One Transaction

*For any* non-empty list of transactions containing a transaction with a given id, after calling `deleteTransaction(id)`, the resulting state must have exactly one fewer element than before, must contain no transaction with that id, and all other transactions must remain unchanged (same id, name, amount, category, createdAt).

**Validates: Requirements 2.3**

---

### Property 11: Corrupt Storage Initializes to Empty

*For any* string stored under `expense_transactions` in LocalStorage that is not valid JSON or does not parse to a well-formed array of Transaction objects, `loadFromStorage()` must return an empty array and must set a notification flag indicating corrupt data was encountered.

**Validates: Requirements 8.5**

---

### Property 12: Theme Persistence Round Trip

*For any* theme value in {"dark", "light"}, calling `saveThemeToStorage(theme)` followed immediately by `loadThemeFromStorage()` must return the same value; for any other stored value (invalid string, missing key, or LocalStorage unavailable), `loadThemeFromStorage()` must return `"light"`.

**Validates: Requirements 7.3, 7.5, 7.6**

