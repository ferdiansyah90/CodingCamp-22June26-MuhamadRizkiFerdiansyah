# Requirements Document

## Introduction

The Expense & Budget Visualizer is a client-side web application built with HTML, CSS, and Vanilla JavaScript. It enables users to track personal expenses and income, visualize spending distributions via charts, review monthly summaries, sort transactions, and toggle between dark and light themes. All data is stored in the browser's Local Storage — no backend server, no external dependencies beyond Chart.js for rendering charts.

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single financial record containing an item name, amount, and category.
- **Category**: One of three predefined classifications for a transaction: Food, Transport, or Fun.
- **Balance**: The running total calculated from all transactions currently stored.
- **Chart**: A pie chart rendered via Chart.js representing spending distribution by category.
- **Monthly_Summary**: An aggregated view of all transactions filtered to a specific calendar month and year.
- **Local_Storage**: The browser's built-in Local Storage API used for persisting all application data client-side.
- **Theme**: The visual color scheme of the App, either Dark Mode or Light Mode.
- **Input_Form**: The UI form through which users enter new transactions.
- **Transaction_List**: The scrollable UI component displaying all stored transactions.
- **Sort_Control**: The UI control that allows users to reorder the Transaction_List.
- **Theme_Toggle**: The UI control that switches the active Theme.

---

## Requirements

### Requirement 1: Add a Transaction

**User Story:** As a user, I want to add a new expense transaction through a form, so that I can record my spending.

#### Acceptance Criteria

1. THE Input_Form SHALL include fields for Item Name (text, max 100 characters), Amount (numeric, range 0.01 to 999,999,999.99), and Category (select: Food, Transport, Fun).
2. WHEN the user submits the Input_Form with all fields filled and a valid Amount, THE App SHALL save the Transaction to Local_Storage and add it to the Transaction_List within 1 second.
3. WHEN the user submits the Input_Form with one or more empty fields, THE App SHALL display an inline validation error message adjacent to each empty field and SHALL NOT save the Transaction.
4. WHEN the user submits the Input_Form with an Amount that is not within the valid range (0.01 to 999,999,999.99), THE App SHALL display an inline validation error message adjacent to the Amount field and SHALL NOT save the Transaction.
5. WHEN a Transaction is successfully saved, THE Input_Form SHALL reset: Item Name to empty string, Amount to empty, and Category to the first option (Food).
6. IF Local_Storage is unavailable when the user submits the Input_Form, THE App SHALL display an error message informing the user that data cannot be saved and SHALL preserve all field values without resetting the form.

---

### Requirement 2: Display and Delete Transactions

**User Story:** As a user, I want to see all my transactions in a scrollable list and remove any entry, so that I can review and correct my records.

#### Acceptance Criteria

1. THE Transaction_List SHALL display all stored Transactions, showing Item Name (max 100 characters), Amount (formatted to 2 decimal places), and Category for each entry.
2. WHEN the number of Transactions exceeds the visible viewport height of the Transaction_List container, THE Transaction_List SHALL become vertically scrollable.
3. WHEN the user clicks the delete control for a Transaction, THE App SHALL remove that Transaction from Local_Storage and from the Transaction_List without a page reload.
4. WHEN the App loads and Local_Storage contains no Transactions, THE Transaction_List SHALL display an empty-state message indicating no transactions have been recorded.

---

### Requirement 3: Display Total Balance

**User Story:** As a user, I want to see my total balance at the top of the page, so that I always know my current financial position at a glance.

#### Acceptance Criteria

1. THE App SHALL display the Balance at the top of the page at all times, formatted to 2 decimal places within the range -999,999,999.99 to 999,999,999.99, calculated as the sum of all Transaction amounts in Local_Storage.
2. WHEN a Transaction is added or deleted, THE App SHALL recalculate and update the Balance display within 100ms.
3. WHEN Local_Storage contains no Transactions, THE App SHALL display a Balance of 0.00.
4. IF Local_Storage is unavailable, THE App SHALL display the Balance calculated from in-memory data for the current session.

---

### Requirement 4: Visualize Spending with a Pie Chart

**User Story:** As a user, I want a pie chart showing spending by category, so that I can understand where my money is going visually.

#### Acceptance Criteria

1. THE Chart SHALL render a pie chart using Chart.js showing the spending distribution across Categories, where each slice represents the absolute amount and percentage of total spending for that Category, and only Categories with at least one Transaction are included.
2. WHEN a Transaction is added or deleted, THE App SHALL update the Chart within 100ms to reflect the current Category totals.
3. THE Chart SHALL display a fixed, consistent color and label (showing the Category name) for each Category (Food, Transport, Fun) across all renders.
4. IF no Transactions exist, THE App SHALL display a text placeholder message in place of the Chart canvas indicating no data is available, and SHALL NOT render the Chart.
5. IF a Category's total amount is zero, THE App SHALL exclude that Category's slice from the Chart.

---

### Requirement 5: Monthly Summary View

**User Story:** As a user, I want to view a monthly summary of my income, expenses, and category breakdown, so that I can understand my financial patterns over time.

#### Acceptance Criteria

1. THE Monthly_Summary SHALL display total income, total expenses, and remaining budget (calculated as total income minus total expenses) for the selected month and year.
2. THE Monthly_Summary SHALL display the sum of expense Transactions assigned to each Category for the selected month and year.
3. WHEN the user selects a different month or year using the navigation controls, THE App SHALL update the Monthly_Summary to reflect data from the newly selected period within 2000ms.
4. THE App SHALL provide navigation controls that allow selecting any month from the earliest recorded Transaction month up to the current calendar month.
5. IF no Transactions exist for the selected month, THE Monthly_Summary SHALL display zero for total income, total expenses, remaining budget, and SHALL render no Category rows.
6. IF data retrieval for the selected month fails, THE App SHALL display an error message and preserve the previously displayed Monthly_Summary data.

---

### Requirement 6: Sort Transactions

**User Story:** As a user, I want to sort my transactions by amount or category, so that I can find and analyze my spending more easily.

#### Acceptance Criteria

1. THE Sort_Control SHALL provide sorting options: Amount Highest to Lowest, Amount Lowest to Highest, and Category A to Z.
2. WHEN the user selects a sort option, THE App SHALL reorder and display the updated Transaction_List according to the selected option within 100ms.
3. WHEN Transactions are sorted by Category A to Z, THE App SHALL group Transactions alphabetically by Category name, with Transactions within each group ordered by date descending.
4. WHEN two or more Transactions have equal Amount values, THE App SHALL order those Transactions by date descending as a tie-breaker.
5. THE sort operation SHALL NOT modify the stored order of Transactions in Local_Storage; it SHALL only affect the displayed order.
6. WHEN the Transaction_List contains zero Transactions, THE Sort_Control SHALL remain visible but the Transaction_List SHALL display the empty-state message unchanged.

---

### Requirement 7: Dark/Light Mode Toggle

**User Story:** As a user, I want to toggle between dark and light themes with a single click, so that I can use the App comfortably in different lighting conditions.

#### Acceptance Criteria

1. THE Theme_Toggle SHALL switch the active Theme between Dark Mode and Light Mode on each click within 100ms, toggling dark→light and light→dark alternately.
2. WHEN the user activates a Theme, THE App SHALL apply the selected Theme simultaneously across all UI components, with no component retaining the previous theme style after transition.
3. WHEN the user activates a Theme, THE App SHALL persist the Theme preference to Local_Storage as the string value "dark" or "light".
4. WHEN the App loads, THE App SHALL read the Theme preference from Local_Storage and apply it before rendering any visible content, preventing a flash of unstyled content.
5. IF no Theme preference exists in Local_Storage, THE App SHALL apply Light Mode as the default Theme before rendering any visible content.
6. IF Local_Storage is unavailable or contains an invalid Theme value, THE App SHALL fall back to Light Mode as the default Theme.

---

### Requirement 8: Data Persistence

**User Story:** As a user, I want my transactions and preferences saved automatically, so that my data is available when I return to the App.

#### Acceptance Criteria

1. THE App SHALL persist all Transactions to Local_Storage within 500ms of every add or delete operation.
2. WHEN the App loads, THE App SHALL read all Transactions from Local_Storage and populate the Transaction_List, Balance, and Chart within 1 second.
3. WHEN the Theme changes, THE App SHALL persist the Theme preference to Local_Storage within 500ms.
4. IF Local_Storage is unavailable, THE App SHALL display an error message informing the user that data cannot be saved and SHALL operate using in-memory data for the current session.
5. IF Local_Storage contains malformed or corrupt Transaction data on load, THE App SHALL discard the corrupt data, initialize with an empty Transaction_List, and display a notification to the user.

---

### Requirement 9: Technical Constraints

**User Story:** As a developer, I want the codebase to follow defined structural rules, so that the project remains maintainable and consistent.

#### Acceptance Criteria

1. THE App SHALL be implemented using only HTML, CSS, and Vanilla JavaScript with no frontend frameworks, build tools, or transpilers.
2. THE App SHALL use Chart.js loaded via CDN as the sole external library, with no other external scripts, stylesheets, or fonts loaded remotely.
3. THE App SHALL contain exactly one CSS file located in the `css/` directory, with no inline `<style>` blocks or inline `style` attributes in the HTML.
4. THE App SHALL contain exactly one JavaScript file located in the `js/` directory, with no inline `<script>` blocks other than the Chart.js CDN `<script>` tag.
5. WHEN the App is opened as a local file in the latest stable versions of Chrome, Firefox, Edge, and Safari, all pages and features SHALL function correctly without requiring a server.
6. IF the Chart.js CDN fails to load, THE App SHALL display a fallback message in place of the Chart indicating the chart library could not be loaded.
