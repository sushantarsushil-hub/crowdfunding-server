# Crowdfunding Platform Backend Architecture Specification (PROJECT_SPEC.md)

## 1. Project Overview

The **Crowdfunding Platform Backend** is a scalable, highly secure, and modular RESTful API built to power a modern crowdfunding web application. The backend operates completely independently from the frontend, delivering role-based access control, credit transaction logic, Stripe payments, automated notifications, campaign moderation pipelines, and approval workflows.

### Core Value Proposition & Business Logic
- **Multi-Role User Hierarchy**: Supports **Supporters**, **Creators**, and **Admins**.
- **Credit Economy System**:
  - **Supporter Registration Bonus**: 50 credits granted **once** upon initial registration.
  - **Creator Registration Bonus**: 20 credits granted **once** upon initial registration.
  - **Admin Registration**: 0 registration credits granted.
  - **Supporter Credit Purchase**: 10 credits for $1.00 USD via Stripe Checkout.
  - **Creator Withdrawal Conversion**: 20 credits = $1.00 USD.
  - **Creator Minimum Withdrawal Threshold**: Creators can request withdrawal only when they have accumulated **at least 200 raised credits**.
  - **Creator Maximum Withdrawal Limit**: Creators cannot request to withdraw more than their current available `raisedCredits`.
- **Contribution Lifecycle**:
  - Contributions begin with status `"pending"`.
  - Creator can **approve** or **reject** pending contributions.
  - **Approved Contribution**: Transfers pending contribution credits to the campaign's `raisedAmount` and increases the Creator's `raisedCredits`.
  - **Rejected Contribution**: Instantly refunds the held credits back to the Supporter's `availableCredits`.
- **Campaign Moderation & Cascade Refund System**:
  - Campaigns are initially created with status `"pending"`.
  - Only **Admin-approved** campaigns (`status: "approved"`) are visible to Supporters and eligible for contributions.
  - Admin can **approve** or **reject** pending campaigns (with optional rejection reasons).
  - **Campaign Deletion Constraint**: Deleting an existing campaign automatically cascades refunds for all approved (and pending) contributions, returning credits back to each contributing Supporter.
- **Withdrawal Moderation Pipeline**:
  - Creator submits a withdrawal request for $N$ credits.
  - Admin reviews and **approves** or **rejects** the withdrawal request.
  - **Admin Approval**: Decreases the Creator's `raisedCredits` by the requested amount and logs the transaction.
- **System-Wide Notification System**:
  - Real-time in-app notification records generated automatically upon key triggers (campaign approval/rejection, contribution approval/rejection, withdrawal request updates, credit purchases, and registration bonuses).

---

## 2. Technology Stack

| Category | Technology | Purpose |
| :--- | :--- | :--- |
| **Runtime Environment** | Node.js (v20+ LTS) | Asynchronous event-driven JavaScript runtime |
| **Web Framework** | Express.js (v4.x) | Lightweight API routing and middleware pipeline |
| **Database & ODM** | MongoDB Atlas & Mongoose (v8.x) | NoSQL document database with strict schema modeling |
| **Authentication** | JSON Web Token (`jsonwebtoken`) & `bcryptjs` | Stateless authentication & 12-round password hashing |
| **OAuth Integration** | `google-auth-library` | Google ID Token verification for seamless Google Sign-In |
| **Payment Gateway** | Stripe Node SDK (`stripe`) | Credit purchasing via Stripe Checkout & Webhook verification |
| **Input Validation** | `express-validator` | Request body, query parameter, and route parameter sanitizer |
| **Security & Middleware**| `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize` | Web security headers, CORS origin enforcement, rate limiting, and NoSQL injection defense |
| **Utilities** | `dotenv`, `cookie-parser` | Environment configuration loading and HTTP-Only cookie parsing |

---

## 3. Folder Structure

The project follows a clean **MVC (Model-View-Controller)** pattern with distinct Service and Middleware layers for separation of concerns:

```
crowdfunding-server/
├── src/
│   ├── config/
│   │   ├── db.js                 # MongoDB connection setup
│   │   ├── stripe.js             # Stripe SDK initialization
│   │   └── googleAuth.js         # Google Auth Client setup
│   ├── constants/
│   │   ├── roles.js              # User role constants ('supporter', 'creator', 'admin')
│   │   ├── status.js             # Entity status constants ('pending', 'approved', 'rejected')
│   │   ├── credits.js            # Conversion constants (REGISTER_SUPPORTER_BONUS=50, etc.)
│   │   └── messages.js           # Standard notification and error response messages
│   ├── controllers/
│   │   ├── authController.js     # Signup, login, Google Sign-In, profile & refresh token
│   │   ├── campaignController.js # Campaign CRUD, Admin approval, public feed
│   │   ├── contributionController.js # Supporter contributions, Creator approve/reject
│   │   ├── withdrawalController.js   # Creator request, Admin approval/rejection
│   │   ├── paymentController.js    # Stripe Checkout Session creation & Webhook handler
│   │   ├── notificationController.js # Notification retrieval and read-state management
│   │   └── userController.js        # User management & credit balance queries
│   ├── middlewares/
│   │   ├── authMiddleware.js     # JWT verification & role authorization (protect, authorize)
│   │   ├── errorMiddleware.js    # Centralized operational and unhandled error handler
│   │   ├── rateLimiter.js        # API request rate limiters
│   │   └── validate.js           # express-validator result inspector
│   ├── models/
│   │   ├── User.js               # User schema & password hashing hooks
│   │   ├── Campaign.js           # Campaign schema
│   │   ├── Contribution.js       # Contribution schema
│   │   ├── Withdrawal.js         # Withdrawal request schema
│   │   ├── Notification.js       # System notifications schema
│   │   └── Transaction.js        # Immutable credit ledger schema
│   ├── routes/
│   │   ├── authRoutes.js         # /api/v1/auth
│   │   ├── userRoutes.js         # /api/v1/users
│   │   ├── campaignRoutes.js     # /api/v1/campaigns
│   │   ├── contributionRoutes.js # /api/v1/contributions
│   │   ├── withdrawalRoutes.js   # /api/v1/withdrawals
│   │   ├── paymentRoutes.js      # /api/v1/payments
│   │   ├── notificationRoutes.js # /api/v1/notifications
│   │   └── adminRoutes.js        # /api/v1/admin
│   ├── services/
│   │   ├── notificationService.js# Helper to construct and emit notification documents
│   │   ├── creditService.js      # Atomic credit operations & transaction logging
│   │   └── stripeService.js      # Stripe payment intent/checkout logic
│   ├── utils/
│   │   ├── AppError.js           # Custom Error class for operational errors
│   │   ├── catchAsync.js         # Async wrapper for eliminating try-catch boilerplate
│   │   └── jwtUtils.js           # Access/Refresh token generation and verification helpers
│   ├── validators/
│   │   ├── authValidator.js      # Signup & Login validation chains
│   │   ├── campaignValidator.js  # Campaign creation & update schemas
│   │   ├── contributionValidator.js # Contribution creation rules
│   │   └── withdrawalValidator.js   # Withdrawal request rules
│   └── app.js                    # Express app instantiation and global middleware wiring
├── .env.example                  # Environment variable blueprint
├── .gitignore                    # Git ignore file
├── index.js                      # HTTP server startup script
├── package.json                  # Dependencies and npm scripts
└── PROJECT_SPEC.md               # Project architecture specification
```

---

## 4. Database Collections

### Collection 1: `users`
Stores user profile information, authentication credentials, role assignments, and credit balances.

```javascript
{
  _id: ObjectId,
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  password: { type: String, required: function() { return !this.googleId; }, select: false },
  googleId: { type: String, unique: true, sparse: true },
  avatar: { type: String, default: "" },
  role: { type: String, enum: ['supporter', 'creator', 'admin'], default: 'supporter', required: true },
  availableCredits: { type: Number, default: 0, min: 0 },
  raisedCredits: { type: Number, default: 0, min: 0 }, // Applicable for Creators
  hasReceivedBonus: { type: Boolean, default: false },
  createdAt: Date,
  updatedAt: Date
}
```

### Collection 2: `campaigns`
Stores campaign details, funding targets, raised amounts, and administrative approval status.

```javascript
{
  _id: ObjectId,
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  category: { type: String, required: true, index: true },
  image: { type: String, required: true },
  goalAmount: { type: Number, required: true, min: 1 }, // in credits
  raisedAmount: { type: Number, default: 0, min: 0 },   // in credits
  deadline: { type: Date, required: true },
  creatorId: { type: ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  rejectionReason: { type: String, default: "" },
  createdAt: Date,
  updatedAt: Date
}
```

### Collection 3: `contributions`
Tracks individual supporter credit contributions to campaigns along with Creator approval state.

```javascript
{
  _id: ObjectId,
  campaignId: { type: ObjectId, ref: 'Campaign', required: true, index: true },
  supporterId: { type: ObjectId, ref: 'User', required: true, index: true },
  creatorId: { type: ObjectId, ref: 'User', required: true, index: true },
  credits: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  rejectionReason: { type: String, default: "" },
  createdAt: Date,
  updatedAt: Date
}
```

### Collection 4: `withdrawals`
Tracks Creator credit payout requests and Admin approval operations.

```javascript
{
  _id: ObjectId,
  creatorId: { type: ObjectId, ref: 'User', required: true, index: true },
  requestedCredits: { type: Number, required: true, min: 200 },
  amountInUSD: { type: Number, required: true }, // calculated as requestedCredits / 20
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  adminId: { type: ObjectId, ref: 'User', default: null },
  rejectionReason: { type: String, default: "" },
  createdAt: Date,
  updatedAt: Date
}
```

### Collection 5: `notifications`
Stores target user alerts generated across various business workflows.

```javascript
{
  _id: ObjectId,
  recipientId: { type: ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { 
    type: String, 
    enum: [
      'REGISTRATION_BONUS',
      'CAMPAIGN_SUBMITTED',
      'CAMPAIGN_APPROVED',
      'CAMPAIGN_REJECTED',
      'CAMPAIGN_REFUNDED',
      'CONTRIBUTION_PLACED',
      'CONTRIBUTION_APPROVED',
      'CONTRIBUTION_REJECTED',
      'WITHDRAWAL_REQUESTED',
      'WITHDRAWAL_APPROVED',
      'WITHDRAWAL_REJECTED',
      'CREDIT_PURCHASED'
    ], 
    required: true 
  },
  isRead: { type: Boolean, default: false },
  entityId: { type: ObjectId, default: null },
  entityType: { type: String, enum: ['Campaign', 'Contribution', 'Withdrawal', 'Transaction'], default: null },
  createdAt: Date
}
```

### Collection 6: `transactions`
Provides an immutable audit log for all credit movements within the system.

```javascript
{
  _id: ObjectId,
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  type: { 
    type: String, 
    enum: [
      'REGISTRATION_BONUS',
      'CREDIT_PURCHASE',
      'CONTRIBUTION_HELD',
      'CONTRIBUTION_APPROVED',
      'CONTRIBUTION_REFUNDED',
      'WITHDRAWAL_PAID'
    ], 
    required: true 
  },
  credits: { type: Number, required: true }, // positive for additions, negative for deductions
  stripeSessionId: { type: String, default: null },
  amountUSD: { type: Number, default: 0 },
  status: { type: String, enum: ['completed', 'failed'], default: 'completed' },
  createdAt: Date
}
```

---

## 5. Database Relationships

```
+-------------------+              +-------------------+
|       User        | 1          * |     Campaign      |
|-------------------|--------------|-------------------|
| _id (PK)          |              | _id (PK)          |
| role              |              | creatorId (FK)    |
| availableCredits  |              | status            |
| raisedCredits     |              +-------------------+
+-------------------+                        | 1
   | 1         | 1                           |
   |           |                             | *
   | *         | *                 +-------------------+
   |           +-------------------|   Contribution    |
   |                               |-------------------|
   | *                             | _id (PK)          |
+-------------------+              | campaignId (FK)   |
|    Withdrawal     |              | supporterId (FK)  |
|-------------------|              | creatorId (FK)    |
| _id (PK)          |              +-------------------+
| creatorId (FK)    |
| adminId (FK)      |
+-------------------+
```

- **User -> Campaign** (One-to-Many): A Creator can own multiple Campaigns. `Campaign.creatorId` references `User._id`.
- **User -> Contribution** (One-to-Many): A Supporter can submit multiple Contributions. `Contribution.supporterId` references `User._id`.
- **Campaign -> Contribution** (One-to-Many): A Campaign receives multiple Contributions. `Contribution.campaignId` references `Campaign._id`.
- **User -> Withdrawal** (One-to-Many): A Creator can place multiple Withdrawal requests. `Withdrawal.creatorId` references `User._id`.
- **User -> Notification** (One-to-Many): A User receives multiple Notifications. `Notification.recipientId` references `User._id`.

---

## 6. User Roles & Capabilities Matrix

| Action / Capability | Supporter | Creator | Admin |
| :--- | :---: | :---: | :---: |
| Initial Registration Credit Bonus | **50 Credits** | **20 Credits** | **0 Credits** |
| Purchase Credits via Stripe ($1 = 10 Credits) | Yes | Optional | No |
| Create New Campaign (Starts as `pending`) | No | **Yes** | No |
| View Approved Campaigns | **Yes** | **Yes** | **Yes** |
| View Pending / Rejected Campaigns | Own only | Own only | **All** |
| Moderate Campaign (`approve` / `reject`) | No | No | **Yes** |
| Delete Own Campaign (Triggers Refunds) | No | **Yes** (Own) | **Yes** (Any) |
| Submit Contribution to Approved Campaign | **Yes** | No | No |
| Moderate Contribution (`approve` / `reject`) | No | **Yes** (Own Campaigns) | No |
| Request Credit Withdrawal (Min 200 Raised) | No | **Yes** | No |
| Moderate Withdrawal Request (`approve`/`reject`) | No | No | **Yes** |
| View Personal Notifications & Transactions | **Yes** | **Yes** | **Yes** |
| Access Admin Dashboard & Platform Analytics | No | No | **Yes** |

---

## 7. Authentication Architecture

### 1. Traditional Email/Password Authentication
- **Password Hashing**: `bcryptjs` using a salt factor of `12`.
- **Password Obfuscation**: Mongoose field setting `select: false` prevents accidental retrieval of password hashes during queries.
- **Login Flow**: Validates email presence, verifies password hash matching via custom schema instance method `user.comparePassword(candidatePassword)`.

### 2. Google OAuth / Sign-In Authentication
- Frontend acquires Google `idToken` using Google Identity Services (GSI).
- Frontend passes `idToken` to backend endpoint `/api/v1/auth/google`.
- Backend uses `google-auth-library` (`OAuth2Client.verifyIdToken()`) to securely unpack and verify payload (verifying audience client ID, email verification, and expiration).
- If user exists: logs user in and generates JWT tokens.
- If user does not exist: creates a new user with the specified role (`supporter` or `creator`), applies the appropriate initial credit bonus, sets `hasReceivedBonus = true`, and returns JWT tokens.

---

## 8. Authorization Architecture

Authorization is enforced using reusable Express middleware layers acting on the decoded `req.user` payload attached during authentication verification.

### Role Authorization Middleware (`authorize(...roles)`)
```javascript
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('Forbidden: You do not have permission to perform this action', 403));
    }
    next();
  };
};
```

### Resource Ownership Authorization Middleware
- `isCampaignOwner`: Ensures that a Creator modifying or deleting a campaign is indeed the author (`campaign.creatorId.equals(req.user._id)`). Admin bypass allowed.
- `isContributionCreator`: Ensures that a Creator approving/rejecting a contribution owns the associated campaign.

---

## 9. JWT Strategy

### Token Structure & Expiration
- **Access Token**:
  - Expiration: `15m` (Short-lived for enhanced security).
  - Transport: Sent in HTTP Authorization header (`Bearer <access_token>`) or set as a secure client cookie.
  - Payload:
    ```json
    {
      "id": "64f1a2b3c4d5e6f7a8b9c0d1",
      "role": "creator",
      "email": "creator@example.com",
      "iat": 1723230000,
      "exp": 1723230900
    }
    ```
- **Refresh Token**:
  - Expiration: `7d` (Long-lived for continuous session renewal).
  - Transport: HTTP-Only, Secure, `SameSite=Strict` cookie (`jwt_refresh`).
  - Endpoint `/api/v1/auth/refresh` reads the cookie, verifies signature, checks database user active state, and issues a fresh Access Token.

---

## 10. API Endpoint Plan

### Auth Endpoints (`/api/v1/auth`)
- `POST /register` - Register new Supporter/Creator/Admin with role & initial credits
- `POST /login` - Password login & token generation
- `POST /google` - Google ID Token authentication
- `POST /refresh` - Renew Access Token via Refresh Token cookie
- `POST /logout` - Clear Auth cookies
- `GET  /me` - Get current authenticated user profile & balance

### User & Credit Endpoints (`/api/v1/users`)
- `GET  /profile` - Fetch detailed user profile & credit balances
- `GET  /transactions` - Fetch user credit audit transaction history

### Campaign Endpoints (`/api/v1/campaigns`)
- `GET  /` - Get all approved campaigns (Public/Supporter view with pagination & search)
- `GET  /:id` - Get specific campaign details
- `POST /` - Create new campaign (Creator only, status defaults to `pending`)
- `PUT  /:id` - Update campaign (Creator/Owner only)
- `DELETE /:id` - Delete campaign (Triggers automated refunds for contributions)
- `GET  /my-campaigns` - Get campaigns created by logged-in Creator

### Contribution Endpoints (`/api/v1/contributions`)
- `POST /` - Submit contribution to an approved campaign (Supporter only, status defaults to `pending`)
- `GET  /my-contributions` - Get contributions made by logged-in Supporter
- `GET  /campaign/:campaignId` - Get contributions received for a specific campaign (Creator/Admin)
- `PATCH /:id/approve` - Approve pending contribution (Creator of campaign only)
- `PATCH /:id/reject` - Reject pending contribution (Creator of campaign only)

### Withdrawal Endpoints (`/api/v1/withdrawals`)
- `POST /` - Request credit withdrawal (Creator only, min 200 raised credits)
- `GET  /my-withdrawals` - Get logged-in Creator's withdrawal requests

### Payment / Stripe Endpoints (`/api/v1/payments`)
- `POST /create-checkout-session` - Create Stripe Checkout Session for credit purchase ($1 = 10 credits)
- `POST /webhook` - Stripe Webhook handler (`express.raw()` body parser) to process payment completion

### Notification Endpoints (`/api/v1/notifications`)
- `GET  /` - Get logged-in user notifications
- `PATCH /:id/read` - Mark single notification as read
- `PATCH /read-all` - Mark all notifications as read

### Admin Endpoints (`/api/v1/admin`)
- `GET  /campaigns/pending` - List all pending campaigns awaiting moderation
- `PATCH /campaigns/:id/approve` - Approve campaign (Makes campaign visible to Supporters)
- `PATCH /campaigns/:id/reject` - Reject campaign with reason
- `GET  /withdrawals/pending` - List all pending withdrawal requests
- `PATCH /withdrawals/:id/approve` - Approve withdrawal (Deducts Creator `raisedCredits`)
- `PATCH /withdrawals/:id/reject` - Reject withdrawal request
- `GET  /analytics` - Platform dashboard metrics (Total users, active campaigns, total contributions, credits circulating)

---

## 11. Request / Response Structure

### Standard Success Response Format
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 45
  }
}
```

### Standard Error Response Format
```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "message": "Insufficient credits to complete contribution",
    "details": null
  }
}
```

---

## 12. Validation Strategy

Input validation is implemented using **`express-validator`** chains attached as middleware prior to controller invocation.

### Key Validation Schema Rules
1. **User Registration**:
   - `email`: Must be a valid email string and normalized.
   - `password`: Strong password requirement (Min 8 chars, 1 uppercase, 1 lowercase, 1 number).
   - `role`: Must be one of `['supporter', 'creator', 'admin']`.
2. **Campaign Creation**:
   - `title`: String, min 5 chars, max 100 chars.
   - `goalAmount`: Positive integer >= 1.
   - `deadline`: Valid ISO8601 date string in the future.
3. **Contribution Request**:
   - `campaignId`: Valid MongoDB ObjectId.
   - `credits`: Positive integer >= 1.
4. **Withdrawal Request**:
   - `requestedCredits`: Integer >= 200.

---

## 13. Error Handling Strategy

Centralized error handling relies on an explicit operational `AppError` class combined with an Express global error handling middleware:

```javascript
// src/utils/AppError.js
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
```

### Handled Operational Scenarios
- **CastError (Invalid Mongo ID)**: Formatted as `400 Bad Request`.
- **Duplicate Field Value (E11000)**: Catches duplicate email errors and formats as `409 Conflict`.
- **ValidationError (Mongoose Validation Failure)**: Unpacks Mongoose error map to clear 400 response.
- **JsonWebTokenError & TokenExpiredError**: Formatted as `401 Unauthorized`.
- **Stripe Signature Verification Error**: Formatted as `400 Bad Request`.

---

## 14. Notification Architecture

The system uses an asynchronous internal `NotificationService` that creates persistent database records whenever key business events occur.

### Notification Event Matrix

| Event Code | Recipient | Trigger Event | Notification Title & Content |
| :--- | :--- | :--- | :--- |
| `REGISTRATION_BONUS` | User | User finishes signup | "Welcome Bonus Credited! You received N credits." |
| `CAMPAIGN_SUBMITTED` | Creator | Campaign created | "Campaign Submitted for Review." |
| `CAMPAIGN_APPROVED` | Creator | Admin approves campaign | "Campaign Approved! Your campaign is now live." |
| `CAMPAIGN_REJECTED` | Creator | Admin rejects campaign | "Campaign Status Update: Your campaign was rejected." |
| `CAMPAIGN_REFUNDED` | Supporter | Campaign deleted | "Campaign Cancelled: N credits refunded to your account." |
| `CONTRIBUTION_PLACED` | Creator | Supporter contributes | "New Contribution Received: N credits pending approval." |
| `CONTRIBUTION_APPROVED` | Supporter | Creator approves contribution | "Contribution Approved! Thank you for supporting." |
| `CONTRIBUTION_REJECTED` | Supporter | Creator rejects contribution | "Contribution Rejected: N credits refunded to your balance." |
| `WITHDRAWAL_REQUESTED` | Admin | Creator requests payout | "New Payout Request: Creator requested N credits." |
| `WITHDRAWAL_APPROVED` | Creator | Admin approves withdrawal | "Withdrawal Approved! $X has been processed." |
| `WITHDRAWAL_REJECTED` | Creator | Admin rejects withdrawal | "Withdrawal Rejected: N credits returned to your raised balance." |
| `CREDIT_PURCHASED` | Supporter | Stripe payment succeeds | "Credits Purchased! 10 credits added to your balance." |

---

## 15. Stripe Architecture

Credit purchases utilize **Stripe Checkout Sessions** paired with verified raw signature Webhooks.

```
+-----------+            +-------------------+            +---------------+
| Supporter | ---------> | Express API       | ---------> | Stripe API    |
| (Frontend)|            | /checkout-session |            | Session Setup |
+-----------+            +-------------------+            +---------------+
                                                                  |
                                                                  v
+-----------+            +-------------------+            +---------------+
| Supporter | <--------- | Redirect URL      | <--------- | Stripe Portal |
| Balance   |            | (Success / Cancel)|            | Payment       |
+-----------+            +-------------------+            +---------------+
      ^                                                           |
      |                  +-------------------+                    |
      +----------------- | Webhook Handler   | <------------------+
                         | /payments/webhook |  (checkout.session.completed)
                         +-------------------+
```

### Sequence Flow
1. **Initiation**: Client calls `POST /api/v1/payments/create-checkout-session` with quantity (number of 10-credit bundles, $1.00 USD each).
2. **Session Creation**: Backend instantiates Stripe Checkout session with `metadata = { userId, creditAmount }`.
3. **Execution**: User completes card checkout on Stripe hosted page.
4. **Webhook Processing**: Stripe fires `checkout.session.completed` event to `POST /api/v1/payments/webhook`.
5. **Fulfillment**: Backend validates raw signature using `stripe.webhooks.constructEvent()`, extracts `userId` and `creditAmount`, updates user `availableCredits` atomically in MongoDB using `$inc`, and creates a `Transaction` and `Notification` log.

---

## 16. Security Strategy

- **HTTP Security Headers (`helmet`)**: Configures essential security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options).
- **CORS Configuration**: Restricts API consumption exclusively to allowed client origins (`FRONTEND_URL`).
- **NoSQL Injection Prevention (`express-mongo-sanitize`)**: Sanitizes user input to strip `$` and `.` characters from parameter objects.
- **Rate Limiting (`express-rate-limit`)**:
  - Global API limiter: Max 100 requests per 15-minute window per IP.
  - Sensitive auth limiter: Max 10 requests per 15-minute window for login/signup endpoints.
- **Password Security**: Passwords hashed with `bcryptjs` (salt round 12), excluded by default from query results (`select: false`).
- **Cookie Flags**: Refresh JWTs served via `HttpOnly`, `Secure` (in production), and `SameSite=Strict` cookies.

---

## 17. Environment Variables

Below is the required `.env` schema detailed in `.env.example`:

```env
# Server Configuration
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# Database Configuration
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/crowdfunding_db?retryWrites=true&w=majority

# JWT Authentication Configuration
JWT_SECRET=your_super_secret_jwt_access_key_32_chars_min
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=your_super_secret_jwt_refresh_key_32_chars_min
JWT_REFRESH_EXPIRES_IN=7d

# Google OAuth Configuration
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com

# Stripe Payment Gateway Configuration
STRIPE_SECRET_KEY=sk_test_51...
STRIPE_WEBHOOK_SECRET=whsec_...

# Business Constants (Optional Overrides)
SUPPORTER_BONUS_CREDITS=50
CREATOR_BONUS_CREDITS=20
CREDIT_PURCHASE_RATE=10
CREDIT_WITHDRAWAL_RATE=20
MIN_WITHDRAWAL_CREDITS=200
```

---

## 18. Deployment Architecture

- **Platform Target**: Render / Vercel / Railway Node server runtime.
- **Database Engine**: Managed MongoDB Atlas M0/M10 Cluster with IP whitelist configured.
- **SSL/TLS**: Mandatory HTTPS termination managed by cloud host edge server.
- **Health Check Endpoint**: Exposed at `GET /health` returning server status, uptime, and database ping results.

---

## 19. Frontend-Backend Communication Strategy

- **API Protocol**: Standard JSON REST over HTTP/2.
- **Base URL**: `/api/v1`
- **Header Standard**: `Authorization: Bearer <access_token>` for protected calls.
- **Credentials Support**: `withCredentials: true` enabled on client HTTP instance to pass Refresh Cookies.
- **CORS Handling**: Server responds with strict `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true`, and `Access-Control-Allow-Headers`.

---

## 20. Development Phases Roadmap

- **Phase 1: Project Initialization & Error Architecture**
  - Setup Express application server, environment loading, database connection, custom `AppError` class, and global error handling middleware.
- **Phase 2: Authentication & User Management Engine**
  - Construct User schema, password hashing hooks, JWT utility helpers, Registration, Login, Google OAuth ID Token verification, and `/me` endpoints.
- **Phase 3: Role-Based Authorization & Middlewares**
  - Build `protect` and `authorize` middleware chains, credit bonus application logic for Supporters (50 credits) and Creators (20 credits).
- **Phase 4: Campaign Management & Admin Moderation Pipeline**
  - Build Campaign schema, Creator campaign CRUD, Admin campaign moderation endpoints (`approve`/`reject`), and Public campaign feed with filters.
- **Phase 5: Contribution Engine & Escrow Refund Logic**
  - Build Contribution schema, Supporter contribution placement (credit deduction/hold), Creator approval/rejection pipeline, and automated cascade refund mechanism on campaign deletion.
- **Phase 6: Creator Withdrawal Pipeline & Admin Moderation**
  - Build Withdrawal schema, Creator withdrawal request (min 200 credits requirement), Admin approval endpoint (with Creator `raisedCredits` deduction), and rejection handler.
- **Phase 7: Stripe Integration & Webhook Handler**
  - Configure Stripe Checkout Session generation ($1 = 10 credits), build raw signature verification webhook endpoint, and credit fulfillment transactions.
- **Phase 8: System Notifications & Audit Logs**
  - Create Notification and Transaction schemas, build notification dispatcher service wired into all core business events, and user notification endpoints.
- **Phase 9: Security Hardening & Validation Testing**
  - Add `express-validator` chains across all endpoints, enable `helmet`, `express-mongo-sanitize`, and rate limiting, and write API endpoint unit/integration tests.
