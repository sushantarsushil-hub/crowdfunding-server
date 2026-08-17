# Crowdfunding Platform Backend Specification (`BACKEND_SPEC.md`)

## 1. Executive Summary & System Overview

The **Crowdfunding Platform Backend** is an independent RESTful API engineered with **Node.js**, **Express.js**, and **MongoDB Atlas**, adhering strictly to the **Model-View-Controller (MVC)** architectural pattern. The system functions as a decoupled backend server that serves as the final authority for all identity, credit transactions, campaign management, moderation pipelines, and financial ledger operations.

### Key Domain Principles & Business Rules
1. **Multi-Role User Hierarchy**:
   - **Supporter**: Discovers approved active campaigns, purchases credits via Stripe, and contributes credits to campaigns.
   - **Creator**: Submits campaigns for approval, manages incoming contributions (approving or rejecting), and requests credit withdrawals.
   - **Admin**: Moderates users, reviews/approves/rejects/suspends campaigns, processes creator withdrawal requests, and manages campaign reports.
2. **Strict Single-Grant Registration Credit Allocation**:
   - **Supporter Registration**: Receives **50 credits** upon account creation (granted exactly once).
   - **Creator Registration**: Receives **20 credits** upon account creation (granted exactly once).
   - **Admin Account Security**: Admin registration via public endpoints is **strictly prohibited**.
3. **Credit Economy & Stripe Payment Processing**:
   - **Credit Purchase Packages** (Server-Enforced):
     - `pkg_100`: **100 Credits** = **$10 USD** ($0.10 / credit)
     - `pkg_300`: **300 Credits** = **$25 USD** ($0.0833 / credit)
     - `pkg_800`: **800 Credits** = **$60 USD** ($0.075 / credit)
     - `pkg_1500`: **1500 Credits** = **$110 USD** ($0.0733 / credit)
   - Prices and credit amounts provided by client requests are **never trusted**; the backend performs static lookup against server configuration before creating Stripe Checkout sessions or processing webhooks.
4. **Creator Withdrawal Conversion & Limits**:
   - **Conversion Rate**: **20 raised credits** = **$1.00 USD**.
   - **Minimum Withdrawal Threshold**: **200 credits** ($10.00 USD).
   - **Maximum Limit**: Creator cannot request to withdraw more than their available `raisedCredits`.
5. **Contribution Lifecycle & Race-Condition Defense**:
   - Initial state: `"pending"`.
   - **Approval by Creator**: Campaign `amountRaised` increases, Creator's `raisedCredits` increases, contribution status becomes `"approved"`, and Supporter receives notification.
   - **Rejection by Creator**: Held credits are immediately returned to Supporter's `credits` balance, status becomes `"rejected"`, and Supporter receives notification.
   - Idempotency checks and MongoDB transaction locks prevent double approval or double refunding.
6. **Campaign Moderation & Cascade Refunds**:
   - Initial status: `"pending"`. Only campaigns with `status: "approved"` and `deadline > Date.now()` are publicly discoverable.
   - **Admin Moderation**: Admin can set status to `"approved"`, `"rejected"`, or `"suspended"`.
   - **Campaign Deletion**: Automatically triggers cascade refunds to all contributing Supporters for non-rejected contributions.

---

## 2. Comprehensive Database Architecture (Mongoose Document Models)

### Data Models & Schemas (`/src/models/`)

#### 1. User Model (`User.js`)
- **Fields**:
  - `name`: String (Required, max 100 chars, trimmed)
  - `email`: String (Required, unique, lowercase, indexed)
  - `photoUrl` / `profile_image`: String (User avatar URL)
  - `passwordHash`: String (Selected false by default, hashed via bcrypt 12 rounds)
  - `googleId`: String (Unique sparse index for OAuth)
  - `role`: String Enum [`supporter`, `creator`, `admin`] (Default: `supporter`)
  - `credits`: Number (Min 0, default 50 for supporter, 20 for creator upon registration)
  - `raisedCredits` / `raised_credits`: Number (Min 0, default 0 for creators)
  - `hasReceivedBonus`: Boolean (Ensures registration bonus is assigned exactly once)
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**: `{ email: 1 }` (Unique), `{ role: 1, email: 1 }`

#### 2. Campaign Model (`Campaign.js`)
- **Fields**:
  - `title` / `campaign_title`: String (Required, 5-120 chars)
  - `story` / `campaign_story`: String (Required)
  - `category`: String (Required, indexed)
  - `fundingGoal` / `funding_goal`: Number (Required, min 1)
  - `minimumContribution` / `minimum_contribution`: Number (Min 1, default 1)
  - `deadline`: Date (Required, indexed)
  - `rewardInfo` / `reward_info`: String
  - `imageUrl` / `image_url` / `campaign_image_url`: String (Required)
  - `creatorId` / `creator_id`: ObjectId ref 'User' (Required, indexed)
  - `creatorName` / `creator_name`: String (Required)
  - `creatorEmail` / `creator_email`: String (Required)
  - `amountRaised` / `amount_raised`: Number (Min 0, default 0, indexed)
  - `status`: String Enum [`pending`, `approved`, `rejected`, `suspended`] (Default `pending`, indexed)
  - `rejectionReason`: String
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**: `{ status: 1, deadline: 1 }`, `{ status: 1, createdAt: -1 }`, `{ creatorId: 1, status: 1 }`, `{ category: 1, status: 1 }`, `{ amountRaised: -1 }`

#### 3. Contribution Model (`Contribution.js`)
- **Fields**:
  - `campaignId` / `campaign_id`: ObjectId ref 'Campaign' (Required, indexed)
  - `campaignTitle` / `campaign_title`: String (Required)
  - `contributionAmount` / `contribution_amount`: Number (Required, min 1)
  - `supporterId` / `supporter_id`: ObjectId ref 'User' (Required, indexed)
  - `supporterEmail` / `supporter_email`: String (Required)
  - `supporterName` / `supporter_name`: String (Required)
  - `creatorId` / `creator_id`: ObjectId ref 'User' (Required, indexed)
  - `creatorName` / `creator_name`: String (Required)
  - `creatorEmail` / `creator_email`: String (Required)
  - `message`: String
  - `status`: String Enum [`pending`, `approved`, `rejected`] (Default `pending`, indexed)
  - `rejectionReason`: String
  - `timestamps`: `createdAt` (`current_date`), `updatedAt`
- **Indexes**: `{ campaignId: 1, createdAt: -1 }`, `{ supporterId: 1, createdAt: -1 }`, `{ creatorId: 1, status: 1, createdAt: -1 }`

#### 4. Payment Model (`Payment.js`)
- **Fields**:
  - `userId` / `user_id`: ObjectId ref 'User' (Required, indexed)
  - `userEmail` / `user_email`: String (Required)
  - `credits`: Number (Required, min 1)
  - `amount`: Number (Required, min 0.01 USD - computed strictly server-side)
  - `currency`: String (Default 'usd')
  - `paymentProvider` / `payment_provider`: String (Default 'stripe')
  - `stripeSessionId` / `stripe_session_id`: String (Unique sparse index)
  - `stripePaymentIntentId` / `stripe_payment_intent_id`: String
  - `status`: String Enum [`pending`, `completed`, `failed`] (Default `pending`, indexed)
  - `timestamps`: `createdAt`, `updatedAt`
- **Indexes**: `{ userId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`

#### 5. Withdrawal Model (`Withdrawal.js`)
- **Fields**:
  - `creatorId` / `creator_id`: ObjectId ref 'User' (Required, indexed)
  - `creatorEmail` / `creator_email`: String (Required)
  - `creatorName` / `creator_name`: String (Required)
  - `withdrawalCredits` / `withdrawal_credit`: Number (Required, min 200)
  - `withdrawalAmount` / `withdrawal_amount`: Number (Required, min 10 USD - computed as credits / 20)
  - `paymentSystem` / `payment_system`: String (Required)
  - `accountNumber` / `account_number`: String (Required)
  - `status`: String Enum [`pending`, `approved`, `rejected`] (Default `pending`, indexed)
  - `rejectionReason`: String
  - `adminId`: ObjectId ref 'User'
  - `processedAt`: Date
  - `timestamps`: `createdAt` (`withdraw_date`), `updatedAt`
- **Indexes**: `{ creatorId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`

#### 6. Notification Model (`Notification.js`)
- **Fields**:
  - `recipientId` / `user_id`: ObjectId ref 'User' (Required, indexed)
  - `toEmail`: String (Required)
  - `title`: String
  - `message`: String (Required)
  - `type`: String (Enum / alert category)
  - `actionRoute`: String
  - `read`: Boolean (Default false, indexed)
  - `timestamps`: `createdAt` (`time`), `updatedAt`
- **Indexes**: `{ recipientId: 1, read: 1, createdAt: -1 }`

#### 7. Report Model (`Report.js`)
- **Fields**:
  - `campaignId` / `campaign_id`: ObjectId ref 'Campaign' (Required, indexed)
  - `campaignTitle` / `campaign_title`: String (Required)
  - `reporterId` / `reporter_id`: ObjectId ref 'User' (Required, indexed)
  - `reporterName` / `reporter_name`: String (Required)
  - `reporterEmail` / `reporter_email`: String (Required)
  - `reason`: String (Required, min 10 chars)
  - `status`: String Enum [`pending`, `reviewed`, `dismissed`, `resolved`] (Default `pending`, indexed)
  - `timestamps`: `createdAt` (`date`), `updatedAt`
- **Indexes**: `{ campaignId: 1, status: 1 }`, `{ reporterId: 1, createdAt: -1 }`

---

## 3. Directory Layout (MVC Architecture)

```
crowdfunding-server/
├── src/
│   ├── config/              # DB, Stripe, Better Auth setup
│   ├── constants/           # Roles, Credit Packages, System Messages
│   ├── controllers/         # Thin HTTP Controllers
│   ├── middlewares/         # Auth, Role, Error & Validation Middlewares
│   ├── models/              # Mongoose Schemas (User, Campaign, Contribution, Payment, Withdrawal, Notification, Report)
│   ├── routes/              # Express API Route Definitions
│   ├── services/            # Core Financial & Business Logic Services
│   ├── utils/               # Async Handler & Custom Error Utilities
│   ├── validators/          # Express-validator Schemas
│   ├── app.js               # Express Application Assembly
│   └── server.js            # HTTP Server Listener
├── BACKEND_SPEC.md          # Architecture & Specification
├── API_DOCUMENTATION.md     # Full REST API Contract Reference
├── ENVIRONMENT_SETUP.md     # Deployment & Environment Configuration Guide
├── README.md                # Project Overview & Quick Start
├── package.json
└── .env.example
```
