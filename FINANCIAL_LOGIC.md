# Crowdfunding Platform - Complete Financial Architecture & Credit Lifecycle Specification

This document provides a comprehensive financial consistency audit, transaction matrix, race condition prevention strategy, and credit accounting lifecycle for the Crowdfunding Platform.

---

## 1. Credit Economy & Valuation Rules

- **Base Platform Currency**: Internal Credits.
- **Credit Purchase Packages (Stripe Checkout)**:
  - `credits_100`: 100 Credits = $10.00 USD ($0.10 / credit)
  - `credits_300`: 300 Credits = $25.00 USD ($0.0833 / credit)
  - `credits_800`: 800 Credits = $60.00 USD ($0.075 / credit)
  - `credits_1500`: 1500 Credits = $110.00 USD ($0.0733 / credit)
- **Creator Payout Conversion**:
  - `20 Raised Credits = $1.00 USD` ($0.05 / credit)
  - Minimum withdrawal threshold: `200 Raised Credits = $10.00 USD`
- **Initial Registration Bonus**:
  - `Supporter`: 50 Credits (Granted exactly once)
  - `Creator`: 20 Credits (Granted exactly once)
  - `Admin`: 0 Credits (Public registration forbidden)

---

## 2. Financial Operations Audit Matrix

| # | Operation | Target Documents | Balance Changes | Atomic? | Duplicate Protection | Rollback Strategy | MongoDB Transaction? |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Registration Bonus** | `User` | Supporter: +50 credits<br>Creator: +20 credits | Yes | `unique: true` index on `email` | Atomic user document creation failure aborts registration. | Recommended |
| **2** | **Credit Purchase** | `Payment`, `User`, `Notification` | Supporter: `credits += packageCredits` | Yes | Webhook idempotency check (`stripeSessionId` + status `completed`) | Pending payment record updated to `failed` if fulfillment throws. | Recommended |
| **3** | **Contribution Creation** | `User` (Supporter), `Contribution`, `Notification` | Supporter: `credits -= amount` | Yes | Atomic `$gte: amount` balance condition | Reserved credits released if contribution document creation fails. | Required |
| **4** | **Contribution Rejection** | `Contribution`, `User` (Supporter), `Notification` | Supporter: `credits += amount` | Yes | State transition lock (`status === 'pending'`) | Transition lock prevents double credit refund. | Required |
| **5** | **Contribution Approval** | `Contribution`, `Campaign`, `User` (Creator), `Notification` | Campaign: `amountRaised += amount`<br>Creator: `raisedCredits += amount` | Yes | State transition lock (`status === 'pending'`) | Status transition lock prevents double approval. | Required |
| **6** | **Campaign Deletion Cascade** | `Campaign`, `Contribution`, `User` (Supporters, Creator), `Notification` | Approved contribs: Supporter `+amount`, Creator `-amount`<br>Pending contribs: Supporter `+amount` | Yes | Multi-doc session or iteration lock | Full transaction rollback across all refunded supporters if error occurs. | Required |
| **7** | **Creator Withdrawal Request** | `User` (Creator), `Withdrawal`, `Notification` | Creator: `raisedCredits -= withdrawalCredits` | Yes | Atomic `$gte: withdrawalCredits` & reservation accounting | Reserved raised credits restored if request creation fails. | Required |
| **8** | **Withdrawal Rejection** | `Withdrawal`, `User` (Creator), `Notification` | Creator: `raisedCredits += withdrawalCredits` | Yes | State transition lock (`status === 'pending'`) | Transition lock prevents double credit restoration. | Required |
| **9** | **Withdrawal Approval** | `Withdrawal`, `Notification` | 0 balance change (credits reserved in Op #7) | Yes | State transition lock (`status === 'pending'`) | Transition lock prevents double payout approval. | Required |

---

## 3. Financial Integrity & Race Condition Protections

### A. Prevention of Negative Credit Balances
- **Mongoose Schema Enforcements**:
  - `User.credits`: `min: [0, 'Available credits cannot be negative']`
  - `User.raisedCredits`: `min: [0, 'Raised credits cannot be negative']`
- **Atomic Balance Updates**:
  ```javascript
  // Prevents race conditions and double-spending concurrently
  const updatedUser = await User.findOneAndUpdate(
    { _id: supporterId, credits: { $gte: contributionAmount } },
    { $inc: { credits: -contributionAmount } },
    { returnDocument: 'after' }
  );
  if (!updatedUser) throw new AppError('Insufficient credits balance', 400);
  ```

### B. Duplicate Payment & Webhook Idempotency
- Stripe Webhook events (`checkout.session.completed`) use strict session idempotency:
  ```javascript
  const existingPayment = await Payment.findOne({ stripeSessionId: session.id, status: 'completed' });
  if (existingPayment) {
    return existingPayment; // Ignore duplicate webhook replay attacks silently
  }
  ```

### C. Safe Withdrawal Reservation Accounting
- To prevent creators from submitting multiple concurrent withdrawal requests against the same credit balance, raised credits are **reserved immediately** upon request creation:
  ```javascript
  const updatedCreator = await User.findOneAndUpdate(
    { _id: creatorId, raisedCredits: { $gte: withdrawalCredits } },
    { $inc: { raisedCredits: -withdrawalCredits } },
    { returnDocument: 'after' }
  );
  ```
- If Admin **approves** the request: Status moves from `pending` -> `approved`. No further balance change occurs (payout sent via bank/payment system).
- If Admin **rejects** the request: Status moves from `pending` -> `rejected`. Reserved credits are safely released back: `$inc: { raisedCredits: withdrawalCredits }`.

### D. Single-State Transition Guardrails (Double Approval / Double Refund Protection)
- Every financial moderation operation verifies current status is `pending` using atomic find-and-update filters:
  ```javascript
  const result = await Contribution.findOneAndUpdate(
    { _id: contributionId, status: 'pending' },
    { status: 'approved' },
    { returnDocument: 'after' }
  );
  if (!result) throw new AppError('Contribution was already processed or rejected.', 400);
  ```

---

## 4. Empirical Financial Audit Test Suite

The financial consistency of all 9 operations is empirically verified in `src/scratch/testFinancialLogicAudit.js`:
1. Registration bonus assigned exactly once.
2. Idempotent payment webhook fulfillment (replay attack protection).
3. Supporter credit reservation & over-spend protection (`$gte` lock).
4. Creator contribution approval & raised credit allocation.
5. Creator contribution rejection & supporter credit refund.
6. Campaign deletion cascade & supporter multi-refunder transaction.
7. Creator withdrawal request & immediate raised credit reservation.
8. Admin withdrawal approval lock (prevents double approval).
9. Admin withdrawal rejection & reserved credit restoration.

All tests execute cleanly under isolated test environments.
