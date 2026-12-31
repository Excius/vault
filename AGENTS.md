# AGENTS.md --- Vault

## 1. Product identity

Vault is an offline-first, Android-first personal money management
application. It is a pool-based financial command centre, not a bank,
investment broker, automatic budgeting service, or conventional
transaction-only expense tracker.

The user manually records income, allocates money to purpose-based
pools, records every real transaction, and moves money between pools.
Vault must never initiate a real-world payment, infer that a payment
occurred, or silently move money.

## 2. Non-negotiable rebuild requirement

- Rebuild the application from scratch as a new product
    implementation.
- Do not preserve, migrate, wrap, or incrementally refactor the
    current UI, navigation, component tree, state model, database
    schema, or business logic.
- Treat the existing app as a read-only reference for discovering
    requirements only.
- Do not reuse existing screens just because they already exist.
- First inspect the repository, identify what is reusable
    infrastructure versus old product implementation, then propose a
    clean replacement architecture.
- Preserve only explicitly required project-level constraints and
    useful assets after verifying them. Do not let the old
    implementation dictate the new one.
- Create a clean implementation plan and obtain approval at the
    project's normal planning checkpoint before destructive repository
    operations. Do not delete user data or files without explicit
    authorization.
- Do not claim the rebuild is complete until the acceptance criteria
    in this document pass.

## 3. Product principles

1. Manual control: all income, allocations, transfers, expenses,
    refunds, and adjustments require explicit user action.
2. Clear accounting: every rupee must be explainable; no hidden balance
    changes.
3. Separation of concepts: total available money, pool allocations,
    unallocated money, and actual transactions are distinct.
4. Rollover by default: balances persist across months unless the user
    explicitly chooses a month-end action.
5. Low cognitive load: show the most useful information first and
    progressively disclose advanced details.
6. Offline-first: core functionality works without internet and without
    an account.
7. Trust: use deterministic calculations, transparent histories,
    confirmations for destructive actions, and reliable backups.
8. Lightweight: avoid unnecessary dependencies, background services,
    animations, and large assets.

## 4. Required technology direction

Use the current supported versions compatible with the repository and
Expo SDK. Verify compatibility before installing or upgrading packages.

Preferred baseline: - Expo and React Native with TypeScript strict
mode. - Expo Router for navigation. - Expo SQLite for durable local
persistence and schema migrations. - Zustand for lightweight client
state where appropriate. - Zod for runtime validation at input and
persistence boundaries. - Lightweight SVG-based charts only where they
improve understanding. - Native platform capabilities for secure device
authentication and local notifications where needed.

Do not introduce a backend, authentication system, analytics SDK,
advertising SDK, or cloud dependency for core functionality. Keep all
financial records on-device. Optional backup/restore may be implemented
separately and must be user-controlled.

All monetary values must be stored as integer paise. Never use
floating-point arithmetic for money. Format currency for display using
Indian rupee conventions.

## 5. Core financial domain model

Model the following concepts explicitly and keep their responsibilities
separate.

### 5.1 Wallet / account balance

The app has a single tracked cash position by default. The user manually
records money entering or leaving their tracked financial position.

- `totalBalance` represents recorded money currently available across
    the app's tracked position.
- It changes only through confirmed income, expense, refund,
    opening-balance, or explicit correction transactions.
- Pool allocations and transfers between pools do not change total
    balance.
- If multiple real-world accounts are added in the future, model them
    as separate tracked accounts without confusing them with purpose
    pools.

### 5.2 Unallocated balance

Unallocated money is part of total balance that is not assigned to any
pool.

Invariant:

`totalBalance = unallocatedBalance + sum(pool.availableBalance)`

This invariant must hold after every committed operation. If the product
later supports pending or reserved amounts, model those separately and
update the invariant explicitly rather than silently changing its
meaning.

### 5.3 Pools

A pool is a purpose-based allocation of money, not a bank account.

Ship with at least three editable starter pools: - Savings - Bills -
Lifestyle / Spending

Users can create, rename, archive, reorder, and customise pools. Each
pool supports: - Name and optional description. - User-selectable icon
from a curated icon set. - User-selectable colour from an accessible
palette. - Current available balance. - Optional monthly target or
desired balance. - Optional suggested allocation rule (fixed amount or
percentage). - Rollover policy. - Optional spending category
associations. - Activity and balance history.

Do not hard-code the starter pools as special cases. They should use the
same domain model as user-created pools.

### 5.4 Income and allocation

The user manually records income such as salary, stipend, reimbursement,
gift, or other income.

After saving income, offer an allocation flow. Do not automatically
distribute money.

The allocation flow should support: - Allocate by amount. - Allocate by
percentage. - Mix amounts and percentages, with clear validation. - Use
saved allocation presets as suggestions. - Show the amount assigned to
each pool and the remaining unallocated amount live. - Apply a suggested
Bills allocation using upcoming recurring bills and known due amounts. -
Let the user edit or override every suggestion. - Prevent allocating
more than the available unallocated balance. - Allow the user to finish
with some money unallocated.

A percentage is a suggestion or user-entered allocation instruction, not
an automatic rule that runs whenever income arrives. Clearly explain the
calculation base and rounding. Any paise rounding remainder should
remain unallocated unless the user assigns it.

### 5.5 Transfers between pools

Users can move money between pools or between a pool and unallocated
money.

- Transfers do not count as income or expenses.
- Every transfer requires explicit confirmation.
- Source pool must have sufficient available balance.
- Store both sides as one atomic transfer event.
- Show transfer history in both affected pools.
- Never allow a transfer to change total balance.

### 5.6 Expenses and transactions

Users manually record each real-world transaction.

Transaction fields should include: - Amount in paise. - Date and
optional time. - Type: income, expense, refund, opening balance, or
correction, with transfers represented separately. - Pool used, where
applicable. - Category. - Payee / merchant, optional. - Note,
optional. - Optional bill association. - Optional attachment/receipt
only if implemented without compromising local-first simplicity.

For an expense: - The user chooses the pool. - The pool must have
sufficient available funds unless the user explicitly chooses a clearly
labelled permitted override flow. - Save the expense and decrement the
pool and total balance atomically. - Do not infer transactions from SMS,
notifications, bank messages, or location. - Support editing and
deletion with clear audit/history behaviour. Correcting a transaction
must keep balances consistent and be traceable.

For refunds: - Let the user choose the destination pool. - Record the
refund explicitly and update total and pool balances correctly.

Provide fast manual entry, sensible defaults, recent categories and
payees, and a clear review before saving. Never sacrifice accounting
correctness for a one-tap shortcut.

## 6. Bills

Bills are a first-class feature and should integrate with the Bills
pool.

A bill can contain: - Name and category. - Expected amount. - Due date
and optional recurrence. - Optional payee and note. -
Paid/unpaid/overdue status. - Optional linked transaction. - Optional
reminder settings.

Bill behaviour: - Recurring bills generate upcoming bill instances
according to their recurrence rule; they do not create expenses or mark
themselves paid automatically. - A user marks a bill paid by recording
or linking an actual expense. - Avoid double-counting: linking an
expense to a bill must not create a second transaction. - Show upcoming
bills, total upcoming amount, paid status, and overdue items. - During
income allocation, recommend reserving the sum of relevant unpaid bills
due within the selected planning period in the Bills pool. - Clearly
show how the recommendation was calculated, which bills were included,
and any excluded or already-funded bills. - The recommendation is
editable and never applied without confirmation. - Allow a bill to be
paid from another pool only through an explicit user choice and record
that choice.

## 7. Rollover and month-end review

Pool balances persist across months by default. Month boundaries must
never silently erase money.

Each pool supports a rollover policy: - Accumulate: retain the entire
remaining balance. - Maintain target: retain up to a configured target
and offer to move excess to unallocated. - Return remainder: offer to
move the remaining balance to unallocated. - Custom: let the user decide
during month-end review.

Month-end review: - Show each pool's opening balance, allocations,
expenses, transfers, and closing balance. - Show proposed actions
separately from completed actions. - Let users keep balances, move
excess to unallocated, or transfer money to another pool. - Support
skipping the review with no changes. - Never execute rollover actions
automatically. - Make repeated opening of the review idempotent; do not
duplicate allocations or transactions.

## 8. Main screens and UX

Design the information architecture before implementing screens. The UI
should feel like a polished modern financial product, not a generic CRUD
template.

Required destinations: 1. Overview / Home 2. Pools 3. Transactions 4.
Bills 5. Insights / History 6. Settings

### Home / Overview

The home screen should answer, at a glance: - How much total money is
recorded? - How much is unallocated? - How much is assigned to pools? -
What has been spent this month? - What bills are upcoming? - What recent
activity happened?

Include: - A clear total balance hero. - A compact allocated versus
unallocated summary. - A useful pool overview. - Upcoming bills. -
Recent transactions. - Obvious manual actions: Add income, Add expense,
Allocate, Transfer.

Avoid clutter, decorative charts with no decision value, and excessive
cards.

### Pools

Provide both an overview and pool detail screen. Each pool detail should
show balance, target/progress where configured, activity, allocation
history, spending, rollover policy, and actions to allocate, spend,
transfer, or edit.

### Transactions

Provide a searchable, filterable, chronological ledger with month
grouping, type and pool filters, category filters, and clear transaction
details. Amounts and signs must be consistent.

### Bills

Provide upcoming, paid, and overdue views with recurrence details and
links to associated transactions.

### Insights

Keep insights useful and explainable: monthly income versus expenses,
spending by pool/category, allocation trends, pool balance trends, and
recurring bill totals. Never imply that pool allocation is expenditure.

### Navigation

Use a small, stable navigation structure. Primary actions should be
reachable quickly. Avoid deeply nested navigation and modal overload.

## 9. Visual design direction

Aim for premium, distinctive, calm, and highly usable. Avoid a generic
finance dashboard, excessive gradients, noisy glassmorphism, oversized
cards, random colours, and visual decoration that competes with the
data.

Create a coherent design system: - Typography scale and consistent
numeric typography. - Deliberate spacing and layout grid. - Accessible
colour tokens with semantic meanings. - Consistent icon family and
stroke weight. - Light and dark themes. - Clear hierarchy between
balance, labels, metadata, and actions. - Reusable buttons, inputs,
sheets, dialogs, list rows, charts, empty states, and loading states. -
Meaningful micro-interactions and restrained motion. - Proper safe-area,
keyboard, and small-screen handling. - Accessibility: contrast, touch
targets, screen-reader labels, dynamic text where practical, and no
colour-only status communication.

Research current high-quality mobile finance and productivity design
patterns from reputable public references and design systems. Use
references for inspiration, not for copying proprietary screens or
assets. Evaluate usability and consistency rather than blindly following
trends.

Before implementation, produce: - Product and navigation map. - Design
principles and visual direction. - Design tokens. - Screen-by-screen
interaction specifications. - Key user flows and edge cases. - A
representative visual prototype or implemented screen set for review,
depending on available tools.

## 10. Architecture and engineering quality

Use a clean, feature-oriented architecture with a clear separation
between: - UI and presentation. - Application/use-case logic. - Domain
models and financial rules. - Persistence and database access.

Requirements: - Keep financial calculations in tested domain functions,
not UI components. - Use repository interfaces or a similarly clear
persistence boundary. - Use SQLite transactions for multi-record
financial operations. - Add schema migrations and a deliberate database
versioning strategy. - Validate all user input with Zod. - Handle dates,
month boundaries, recurrence, and time zones consistently. - Use stable
IDs and deterministic ordering. - Avoid global state for data that
belongs in a local screen. - Avoid unnecessary abstraction and
dependency proliferation. - Provide robust error, empty, loading, and
offline states. - Never silently swallow persistence errors.

## 11. Data integrity and invariants

Write tests for these invariants before relying on the UI:

1. Allocating money decreases unallocated balance and increases pool
    balance by exactly the same amount.
2. Moving money between pools changes neither total balance nor total
    allocated money.
3. An expense decreases total balance and the selected pool by the same
    amount.
4. Income increases total balance and unallocated balance by the same
    amount before any optional manual allocation.
5. A refund increases total balance and the chosen destination pool by
    the same amount.
6. A bill becoming paid requires an actual linked expense; bill status
    alone must not change balances.
7. Month rollover never changes balances unless the user confirms a
    transfer.
8. Pool archiving must not destroy its historical transactions or
    balances.
9. Deleting or correcting records must preserve a consistent,
    explainable ledger.
10. All operations must be safe against partial writes and duplicate
    submissions.
11. All money calculations use integer paise.
12. The sum of unallocated money and pool balances reconciles to total
    balance.

Use unit tests for domain logic, integration tests for database
operations, and end-to-end tests for critical flows where the available
test environment supports them.

## 12. Security, privacy, backup, and reliability

- No account or server is required for normal use.
- Financial data stays local by default.
- Support optional app lock with device biometrics and a PIN, using
    platform-secure storage for secrets.
- Never store a raw PIN.
- Avoid logging sensitive financial details.
- Provide a clear backup and restore flow. If Google Drive backup is
    implemented, use explicit user initiation and supported
    authentication; do not claim a backup succeeded until verified.
- Backup must include a versioned schema and integrity checks.
- Restore must preview the backup, explain overwrite/merge behaviour,
    and require confirmation.
- Keep database writes atomic and protect against corrupted or
    interrupted restores.

## 13. MCPs, skills, and tools

Before implementation, inspect the tools, MCP servers, and skills
actually available in the development environment.

Use relevant tools where they materially improve the result: - Design
references or design-system documentation for UI research. - Browser
automation or screenshot inspection for visual QA. - Expo / React Native
documentation tools for version and API verification. - Testing tools
for unit, integration, and end-to-end coverage. - Accessibility
inspection tools where available.

Do not invent MCP server names, claim a tool is installed when it is
not, or add dependencies just because they are fashionable. Report: -
Which available MCPs or skills were inspected. - Which are genuinely
useful and why. - Which additional tools would help but are not
currently available. - Any setup or permissions the user must approve.

Do not block the rebuild waiting for optional MCPs. Continue with the
best available local workflow.

## 14. Required workflow

Work in deliberate phases:

### Phase 1 --- Audit and reset plan

- Inspect repository structure, package manifests, Expo configuration,
    existing screens, database, tests, and assets.
- Identify constraints that must remain and old implementation that
    must be replaced.
- Do not modify or delete anything yet.
- Present the proposed new architecture, feature list,
    migration/data-discard implications, and rebuild plan.

### Phase 2 --- Product and UX design

- Define domain terminology and financial rules.
- Define navigation and screen flows.
- Define design system and visual direction.
- Specify edge cases, empty states, error states, and confirmations.
- Review the design for simplicity and consistency.

### Phase 3 --- Foundation

- Establish the clean project structure, theme, navigation, database,
    migrations, validation, and test setup.
- Implement and test the financial domain model before connecting the
    UI.

### Phase 4 --- Core financial workflows

Implement in this order: 1. Opening balance and income entry. 2.
Unallocated balance. 3. Pool creation and editing. 4. Manual
amount/percentage allocation. 5. Pool-to-pool and pool-to-unallocated
transfers. 6. Manual expense and refund entry. 7. Transaction ledger. 8.
Bills and bill-linked expenses. 9. Rollover and month-end review.

### Phase 5 --- Premium UI and insights

- Build the overview, pool details, bills, insights, and settings
    screens.
- Add useful visualisations only after calculations are tested.
- Refine animations, accessibility, empty states, and responsive
    layouts.

### Phase 6 --- Verification

- Run type checks, linting, unit tests, integration tests, and
    supported end-to-end tests.
- Test a complete sample month, including income, allocation,
    spending, bill payment, transfer, and rollover.
- Verify all financial invariants and persistence after app restart.
- Inspect screenshots on realistic Android screen sizes.
- Fix visual and functional defects before declaring completion.

### Phase 7 --- Handover

Provide: - Architecture overview. - Implemented features and known
limitations. - Database schema and migration notes. - Test commands and
results. - Setup/run/build instructions. - MCPs or skills used and
suggested. - Any decisions requiring user approval.

## 15. Acceptance criteria

The rebuild is not complete until: - The new application is visibly and
structurally a fresh implementation, not a restyled old app. - A user
can record income and see it enter unallocated balance. - A user can
manually allocate by amount or percentage. - At least three starter
pools can be edited and custom pools can be created. - Icons and colours
can be customised. - Pool balances persist across months. - Each pool
supports its own rollover behaviour. - Money can be transferred between
pools without affecting total balance. - Every actual expense is
manually recorded and deducted from the selected pool and total
balance. - Bills can be created, recur, and be linked to actual expenses
without double-counting. - Bills allocation recommendations are
transparent, editable, and never automatic. - The ledger and pool
histories reconcile. - Data persists offline and after app restart. -
Core accounting invariants are covered by automated tests. - The UI is
accessible, polished, consistent, and usable on Android. - No
unsupported claims are made about backups, tests, or completed
functionality.

## 16. Product decisions that must not be changed silently

- Vault is a manual-control application.
- Pools are purpose-based envelopes, not bank accounts.
- Allocation is not spending.
- Transfers are not income or expenses.
- Bills are not paid merely because a due date passes.
- Rollover is never automatic unless a future explicit user setting
    authorises a clearly previewed and reversible rule.
- No mandatory backend, login, ads, or tracking.
- All monetary arithmetic uses integer paise.

When a requirement is ambiguous, document the ambiguity and ask one
focused question if it affects financial correctness. Otherwise choose
the simplest safe behaviour, document the assumption, and continue. Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: <https://docs.expo.dev/versions/latest/index.md>
