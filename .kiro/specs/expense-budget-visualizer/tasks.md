# Implementation Plan: Expense & Budget Visualizer

## Overview

Build a fully client-side Expense & Budget Visualizer delivered as three static files (`index.html`, `css/style.css`, `js/app.js`). Tasks are ordered so each step builds on the last — scaffold first, then styles, then JS layers (storage → business logic → state/bootstrap → render → chart → monthly summary → theme → form UI → error handling).

---

## Tasks

- [x] 1. Create project scaffold and HTML skeleton
  - [x] 1.1 Create folder structure and `index.html` with full HTML skeleton
    - Create `index.html`, `css/` directory, `js/` directory
    - Add `<!DOCTYPE html>`, `<html lang="en" data-theme="light">`, `<head>` with charset, viewport, title, and `<link rel="stylesheet" href="css/style.css">`
    - Add FOUC-prevention inline IIFE `<script>` at the top of `<body>` that reads `localStorage.getItem('expense_theme')` and sets `document.documentElement.setAttribute('data-theme', ...)` defaulting to `"light"`
    - Add all semantic HTML sections: `<header>` with `#theme-toggle` button, `.balance-section` with `#balance-display`, `#global-message` div, `.app-grid` main with `.panel--left` and `.panel--right`
    - Add `<form id="transaction-form">` with fields for `#item-name`, `#amount`, `#category` (select with Food/Transport/Fun options), each with adjacent `<span class="field-error">` elements, and a submit button
    - Add `.sort-control` with `#sort-select` containing the four sort options (default, amount-high, amount-low, category-az)
    - Add `<ul id="transaction-list">` and `<p id="empty-state" hidden>` inside `.transaction-list-wrapper`
    - Add `.chart-container` with `<canvas id="spending-chart">`, `#chart-empty-state`, `#chart-cdn-error`
    - Add `.monthly-summary` with `#prev-month`, `#next-month`, `#month-label`, `<dl class="summary-totals">` with `#summary-income`, `#summary-expenses`, `#summary-remaining`, `<table id="summary-category-table" hidden>`, and `#summary-empty-state`
    - Add Chart.js CDN `<script>` and `<script src="js/app.js">` at the bottom of `<body>`
    - Create `css/style.css` and `js/app.js` as empty files
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 7.4_

- [x] 2. Implement CSS foundation and theming
  - [x] 2.1 Define CSS custom properties and dark-mode overrides in `css/style.css`
    - Add `:root {}` block with all design tokens: color palette (bg, surface, border, text, text-muted, primary, primary-hover, danger, success, income, expense), category accent colors (food, transport, fun), spacing scale (xs/sm/md/lg/xl), typography variables (font-base, font-mono, text-sm through text-xl), border radii, shadow, and transition
    - Add `[data-theme="dark"] {}` block overriding all color tokens with dark-mode values as specified in the design
    - Add `* { transition: var(--transition-theme); }` so theme switch animates all themed elements
    - _Requirements: 7.1, 7.2, 9.3_

  - [x] 2.2 Implement CSS Grid layout, balance banner, and base component styles
    - Style `body` with `var(--color-bg)`, `var(--font-base)`, `var(--color-text)`, margin 0
    - Style `.app-header` as flexbox row with space-between alignment
    - Style `.balance-section` as full-width banner with prominent `#balance-display` using `var(--text-xl)` and `var(--font-mono)`
    - Style `.app-grid` as a two-column CSS Grid (`grid-template-columns: 1fr 1fr`, `gap: var(--space-lg)`)
    - Add `@media (max-width: 768px)` breakpoint collapsing `.app-grid` to a single column
    - Style `.transaction-list-wrapper` with `max-height` and `overflow-y: auto` for scrolling
    - Style `.transaction-item` as flexbox row with name, category badge (`.category--food`, `.category--transport`, `.category--fun` using the matching CSS custom property colors), amount, and delete button
    - Style `.form`, `.form-group`, labels, inputs, and select using design tokens
    - Style `.field-error` with `var(--color-danger)` and `var(--text-sm)`
    - Style `.global-message` with variant classes (error/success) using danger/success colors
    - Style `.btn`, `.btn--primary`, `.btn--icon`, `.btn--delete` per BEM-lite convention
    - Style `.sort-control`, `.month-nav`, `.summary-totals`, `.summary-table`, `.empty-state`
    - Style `.chart-container` with centered content and max-width constraint
    - _Requirements: 2.2, 3.1, 9.3_

- [x] 3. Implement constants, state object, and storage layer in `js/app.js`
  - [x] 3.1 Define constants and state object
    - Define `STORAGE_KEY_TRANSACTIONS = 'expense_transactions'` and `STORAGE_KEY_THEME = 'expense_theme'`
    - Define `CATEGORIES = ['Food', 'Transport', 'Fun']`
    - Define `SORT_OPTIONS` object mapping the four option values
    - Define `CATEGORY_COLORS` object with `bg` and `border` hex values for Food, Transport, and Fun
    - Define `const state = { transactions: [], theme: 'light', sortOption: 'default', currentYear, currentMonth, chartInstance: null, localStorageAvailable: true }`
    - _Requirements: 9.1_

  - [x] 3.2 Implement storage layer functions
    - Implement `probeLocalStorage()`: wrap `localStorage.setItem` / `removeItem` in try/catch; return `true` if succeeds, `false` otherwise
    - Implement `loadFromStorage()`: wrap `JSON.parse(localStorage.getItem(STORAGE_KEY_TRANSACTIONS))` in try/catch; return parsed array if valid, return `[]` and set a `corruptDataDetected` flag if parse fails or result is not an array
    - Implement `saveToStorage(transactions)`: call `localStorage.setItem(STORAGE_KEY_TRANSACTIONS, JSON.stringify(transactions))` only if `state.localStorageAvailable` is true; silently skip otherwise
    - Implement `loadThemeFromStorage()`: read `localStorage.getItem(STORAGE_KEY_THEME)`; return the value if it is `"dark"` or `"light"`, else return `"light"`
    - Implement `saveThemeToStorage(theme)`: call `localStorage.setItem(STORAGE_KEY_THEME, theme)` only if `state.localStorageAvailable` is true
    - _Requirements: 7.3, 7.5, 7.6, 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 4. Implement business logic functions in `js/app.js`
  - [x] 4.1 Implement `generateUUID()` and `validateForm()`
    - Implement `generateUUID()`: use `crypto.randomUUID()` if available; otherwise fall back to `Math.random()` hex concatenation producing a valid UUID-like string
    - Implement `validateForm(name, amount, category)`: return an error map object; name must be non-empty after `.trim()`, ≤ 100 chars; amount must be a number in `[0.01, 999999999.99]`; category must be in `CATEGORIES`; return empty object `{}` if all valid
    - _Requirements: 1.1, 1.3, 1.4_

  - [x] 4.2 Implement `addTransaction()` and `deleteTransaction()`
    - Implement `addTransaction(name, amount, category)`: call `validateForm()`; on error return the error map; on success create a Transaction object with `id: generateUUID()`, `name: name.trim()`, `amount: parseFloat(amount)`, `category`, `createdAt: new Date().toISOString()`; push to `state.transactions`; call `saveToStorage(state.transactions)`; return the new transaction
    - Implement `deleteTransaction(id)`: filter `state.transactions` removing the entry with matching id; reassign `state.transactions`; call `saveToStorage(state.transactions)`
    - _Requirements: 1.2, 1.5, 2.3, 8.1_

  - [x] 4.3 Implement `computeBalance()`, `computeCategoryTotals()`, and `computeMonthlySummary()`
    - Implement `computeBalance(transactions)`: return `transactions.reduce((sum, tx) => sum + tx.amount, 0)` — returns `0` for empty array
    - Implement `computeCategoryTotals(transactions)`: iterate transactions and accumulate amounts per category key; only include categories with a positive total in the returned object
    - Implement `computeMonthlySummary(transactions, year, month)`: filter transactions by matching `createdAt` year and 0-indexed month; compute `totalIncome` (sum of positive amounts), `totalExpenses` (sum of positive amounts treated as expenses per the app model — all amounts are expenses for this app), `remaining = totalIncome - totalExpenses`, and a per-category breakdown; return all zeros and empty breakdown when no transactions match
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.5, 5.1, 5.2, 5.5_

  - [x] 4.4 Implement `sortTransactions()`
    - Implement `sortTransactions(transactions, option)`: return a **new array** (never mutate input); implement four sort modes: `"default"` (original insertion order), `"amount-high"` (descending amount; tie-break by `createdAt` descending), `"amount-low"` (ascending amount; same tie-break), `"category-az"` (alphabetical category; tie-break by `createdAt` descending within each group)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 5. Implement DOM helpers and render layer in `js/app.js`
  - [x] 5.1 Implement DOM helper functions
    - Implement `$(selector)`: shorthand for `document.querySelector(selector)`
    - Implement `showFieldError(fieldId, msg)`: set text content of `#<fieldId>-error` span and add `is-invalid` class to the input
    - Implement `clearFieldErrors()`: clear all `.field-error` spans and remove `is-invalid` classes from all inputs
    - Implement `showGlobalMessage(msg, type)`: set `#global-message` text, add type class (`error` or `success`), and remove `hidden` attribute
    - Implement `clearGlobalMessage()`: set `#global-message` to hidden and clear its text
    - Implement `formatCurrency(amount)`: return `amount.toFixed(2)`
    - Implement `formatDate(isoString)`: parse ISO string and return a human-readable locale date string
    - _Requirements: 1.3, 1.4, 1.6, 8.4_

  - [x] 5.2 Implement `renderBalance()` and `renderTransactionList()`
    - Implement `renderBalance()`: call `computeBalance(state.transactions)`; set `#balance-display` text to `formatCurrency(balance)`
    - Implement `renderTransactionList()`: call `sortTransactions(state.transactions, state.sortOption)`; if empty, show `#empty-state` and clear list; otherwise hide `#empty-state` and build `<li class="transaction-item" data-id="...">` elements for each transaction with name, category badge, formatted amount, and delete button; set `#transaction-list` innerHTML
    - _Requirements: 2.1, 2.2, 2.4, 3.1, 3.2, 6.1, 6.2_

  - [x] 5.3 Implement `renderSortControl()` and `applyTheme()`
    - Implement `renderSortControl()`: set `#sort-select` value to `state.sortOption`; sort control always remains visible (even when list is empty)
    - Implement `applyTheme(theme)`: set `document.documentElement.setAttribute('data-theme', theme)`; update `#theme-toggle` aria-label and inner content (sun/moon icon) to reflect current theme
    - _Requirements: 6.6, 7.1, 7.2, 7.4_

  - [x] 5.4 Implement master `render()` function
    - Implement `render()` that calls in order: `renderBalance()`, `renderTransactionList()`, `renderChart()`, `renderMonthlySummary()`, `renderSortControl()`
    - _Requirements: 3.2, 4.2_

- [x] 6. Implement Chart.js integration in `js/app.js`
  - [x] 6.1 Implement chart helper functions and `initChart()`
    - Implement `isChartJsLoaded()`: return `typeof Chart !== 'undefined'`
    - Implement `buildChartData(categoryTotals)`: iterate over `CATEGORIES`, filter to those with a non-zero total in `categoryTotals`, build `labels`, `data`, `backgroundColor`, and `borderColor` arrays using `CATEGORY_COLORS`
    - Implement `initChart(canvas)`: create `new Chart(ctx, config)` using the pie chart configuration from the design (responsive, legend at bottom, custom tooltip callback showing `$amount (percent%)`); assign to `state.chartInstance`
    - _Requirements: 4.1, 4.3_

  - [x] 6.2 Implement `updateChart()`, `destroyChart()`, and `renderChart()`
    - Implement `updateChart(categoryTotals)`: update `state.chartInstance.data` with new labels/data arrays from `buildChartData()` and call `state.chartInstance.update()`
    - Implement `destroyChart()`: call `state.chartInstance.destroy()`; set `state.chartInstance = null`
    - Implement `renderChart()`: if `!isChartJsLoaded()`, hide canvas and show `#chart-cdn-error`, return; compute `categoryTotals = computeCategoryTotals(state.transactions)`; if no categories have data, call `destroyChart()` (if instance exists), hide canvas, show `#chart-empty-state`, return; otherwise hide both empty states, show canvas; if `state.chartInstance` is null call `initChart()`, else call `updateChart(categoryTotals)`
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 9.6_

- [x] 7. Implement monthly summary rendering in `js/app.js`
  - [x] 7.1 Implement `renderMonthlySummary()`
    - Implement `renderMonthlySummary()`: call `computeMonthlySummary(state.transactions, state.currentYear, state.currentMonth)`; set `#month-label` text to a human-readable "Month YYYY" string (use `Intl.DateTimeFormat` or `toLocaleString`)
    - Set `#summary-income`, `#summary-expenses`, `#summary-remaining` text using `formatCurrency()`
    - If no transactions for the month, hide `#summary-category-table`, show `#summary-empty-state`; otherwise populate `#summary-category-body` with `<tr>` rows for each category in the breakdown, hide `#summary-empty-state`, show table
    - Disable `#prev-month` button when `state.currentMonth` / `state.currentYear` is at or before the earliest recorded transaction month; disable `#next-month` when at the current calendar month
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 8. Implement bootstrap, event listeners, and form submit handler in `js/app.js`
  - [x] 8.1 Implement `init()` and `attachEventListeners()`
    - Implement `init()`: call `probeLocalStorage()` → set `state.localStorageAvailable`; if unavailable call `showGlobalMessage('Data cannot be saved — LocalStorage is unavailable. Changes will be lost when you close this page.', 'error')`; call `loadThemeFromStorage()` → `state.theme`; call `applyTheme(state.theme)`; call `loadFromStorage()` → `state.transactions`; if corrupt data was detected call `showGlobalMessage('..corrupt data...', 'error')`; call `render()`; call `attachEventListeners()`
    - Register `document.addEventListener('DOMContentLoaded', init)`
    - Implement `attachEventListeners()`: wire `#transaction-form` submit, `#transaction-list` click delegation (delete buttons via `closest('[data-id]')`), `#sort-select` change, `#theme-toggle` click, `#prev-month` click, `#next-month` click
    - _Requirements: 7.4, 7.5, 8.2, 8.4, 8.5_

  - [x] 8.2 Implement form submit handler with inline validation and reset
    - In the form submit handler: call `event.preventDefault()`; call `clearFieldErrors()`; call `clearGlobalMessage()`; call `validateForm(name, amount, category)`; if errors exist call `showFieldError()` for each and return without saving
    - If valid: call `addTransaction()`; if LocalStorage unavailable show global error and preserve form values (do not reset); if save succeeded call `render()` and reset form (name → `''`, amount → `''`, category → `'Food'`)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 8.3 Implement delete, sort, theme toggle, and month navigation handlers
    - Delete handler (event delegation on `#transaction-list`): if `event.target` matches `.btn--delete`, read `data-id` from closest `.transaction-item`; call `deleteTransaction(id)`; call `render()`
    - Sort handler (`#sort-select` change): set `state.sortOption = event.target.value`; call `renderTransactionList()` only
    - Theme toggle handler (`#theme-toggle` click): toggle `state.theme` between `'dark'` and `'light'`; call `applyTheme(state.theme)`; call `saveThemeToStorage(state.theme)`
    - Prev-month handler: decrement `state.currentMonth`; if it underflows below 0 set to 11 and decrement `state.currentYear`; call `renderMonthlySummary()`
    - Next-month handler: increment `state.currentMonth`; if it overflows above 11 set to 0 and increment `state.currentYear`; call `renderMonthlySummary()`; disable next-month button when month/year equals current calendar month/year
    - _Requirements: 2.3, 6.1, 6.2, 6.5, 7.1, 7.3, 5.3, 5.4_

- [x] 9. Checkpoint — verify core functionality end-to-end
  - Open `index.html` from the filesystem (`file://`) in Chrome and Firefox
  - Confirm: transactions can be added and deleted, balance updates, chart renders, monthly summary is correct, sort options work, theme toggles and persists across page reload, LocalStorage stores data correctly
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Implement error and edge-case handling
  - [x] 10.1 Harden LocalStorage unavailability path
    - In `init()`, when `probeLocalStorage()` returns false: ensure `showGlobalMessage()` fires with a clear user-facing message; ensure all `saveToStorage` / `saveThemeToStorage` calls are no-ops; ensure `computeBalance()` / `render()` still work from `state.transactions` in memory
    - Verify that the form does not reset on a successful add when LocalStorage is unavailable (Req 1.6: preserve field values and show error)
    - _Requirements: 1.6, 3.4, 8.4_

  - [x] 10.2 Harden corrupt JSON and Chart.js CDN failure paths
    - In `loadFromStorage()`, ensure the try/catch properly sets a module-level `let corruptDataDetected = false` flag before returning `[]`; `init()` reads this flag and calls `showGlobalMessage()`
    - In `renderChart()`, verify the `isChartJsLoaded()` guard hides `<canvas>` (set `display: none` or `hidden` attribute) and shows `#chart-cdn-error`; this must survive `render()` being called multiple times
    - _Requirements: 8.5, 9.6_

  - [x] 10.3 Verify all empty-state regions
    - Ensure `renderTransactionList()` shows `#empty-state` and `#sort-select` remains visible when `state.transactions` is empty
    - Ensure `renderChart()` shows `#chart-empty-state` (not the CDN error) when transactions exist but all category totals are zero, or when transactions array is empty
    - Ensure `renderMonthlySummary()` shows `#summary-empty-state` and hides the category table when the selected month has no transactions
    - _Requirements: 2.4, 4.4, 5.5, 6.6_

- [x] 11. Final checkpoint — full regression pass
  - Confirm all acceptance criteria from Requirements 1–9 are met by manually exercising each user story
  - Confirm no inline `<style>` blocks or non-CDN `<script>` blocks appear in `index.html` (except the FOUC-prevention IIFE and Chart.js CDN tag)
  - Confirm the app works when opened as a `file://` URL (no server required)
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` would be optional test sub-tasks — this project has no automated test setup (NFR-1), so no `*` tasks appear. All sub-tasks are implementation tasks.
- Each task references specific requirements for full traceability.
- Checkpoints (tasks 9 and 11) are manual verification steps, not automated test runs.
- The FOUC-prevention `<script>` block in `index.html` is the sole exception to the no-inline-script rule, as explicitly permitted by the design.
- The design's `computeMonthlySummary` treats all transaction amounts as expenses (the app records spending). Income tracking beyond the balance is a display concern only.

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.2"] },
    { "id": 3, "tasks": ["4.1", "4.3", "4.4"] },
    { "id": 4, "tasks": ["4.2", "5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "6.1"] },
    { "id": 6, "tasks": ["5.4", "6.2", "7.1"] },
    { "id": 7, "tasks": ["8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3"] },
    { "id": 9, "tasks": ["10.1", "10.2", "10.3"] }
  ]
}
```
