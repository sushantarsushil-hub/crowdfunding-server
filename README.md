# Crowdfunding Platform - Independent REST API Backend

A scalable, secure, and production-ready **Crowdfunding Platform Backend REST API** built with **Node.js**, **Express.js**, **MongoDB Atlas**, **Better Auth**, and **Stripe**. Designed adhering to strict **Model-View-Controller (MVC)** design principles, this API serves as the sole source of truth for user authentication, role authorization, campaign moderation, credit economy management, and financial payouts.

---

## 📋 Features & Capabilities

- 🔐 **Authentication & Security**:
  - Email/Password authentication & Google OAuth ID token verification powered by Better Auth.
  - Signed JSON Web Tokens (JWT) for stateless API session authorization.
  - Server-enforced role authorization (`supporter`, `creator`, `admin`).
  - No public registration for `admin` role.
  - Protection against XSS, clickjacking, NoSQL injection, and request flooding via Helmet, `express-mongo-sanitize`, CORS, and rate limiting.

- 💰 **Credit Economy & Stripe Payments**:
  - **One-Time Registration Bonus**: Supporter gets **50 credits**; Creator gets **20 credits**.
  - **Stripe Credit Purchase Packages** (Server-Side Price Control):
    - `100 Credits`: **$10 USD**
    - `300 Credits`: **$25 USD**
    - `800 Credits`: **$60 USD**
    - `1500 Credits`: **$110 USD**
  - **Creator Withdrawal Pipeline**:
    - Conversion Rate: **20 raised credits** = **$1 USD**.
    - Minimum threshold: **200 credits** ($10 USD).
    - Cannot request more than current `raisedCredits`.

- 🚀 **Campaign Moderation & Contribution Lifecycle**:
  - Campaigns are created in `"pending"` status.
  - Admin approves, rejects, or suspends campaigns. Only approved active campaigns are discoverable.
  - Supporters contribute credits to active campaigns.
  - Creators approve incoming contributions (raising campaign total) or reject them (refunding supporter credits instantly).
  - Campaign deletion triggers automated cascade refunds to all contributing Supporters.

- 🔔 **Automated In-App Notifications & Reports**:
  - Real-time in-app notification records generated upon contribution approvals/rejections, campaign status updates, withdrawal progress, and credit purchases.
  - Campaign reporting system for Supporters to flag suspicious projects for Admin review.

---

## 🛠️ Technology Stack

| Component | Technology |
| :--- | :--- |
| **Runtime & Server** | Node.js (v20+ LTS), Express.js (v5.x) |
| **Database & ODM** | MongoDB Atlas, Mongoose (v9.x) |
| **Authentication** | Better Auth / JWT (`jsonwebtoken`, `bcryptjs`), `google-auth-library` |
| **Payment Gateway** | Stripe Node SDK (`stripe` v22.x) |
| **Security & Middleware**| `helmet`, `cors`, `express-rate-limit`, `express-mongo-sanitize`, `express-validator` |
| **Utilities** | `dotenv`, `cookie-parser` |

---

## 📁 Repository Structure (MVC Architecture)

```
crowdfunding-server/
├── src/
│   ├── config/              # MongoDB connection & Stripe initialization
│   ├── constants/           # Roles, Credit Packages, System Messages
│   ├── controllers/         # Thin HTTP Request Controllers
│   ├── middlewares/         # JWT Auth, Role Gatekeeper, Rate Limiter & Errors
│   ├── models/              # Mongoose Schemas (User, Campaign, Contribution, Withdrawal, Report, Notification)
│   ├── routes/              # Express API Routes (/api/v1/...)
│   ├── services/            # Isolated Financial & Business Logic Services
│   ├── utils/               # Async Handlers & Error Classes
│   ├── validators/          # Input Validation Rules
│   ├── app.js               # Express Application Setup
│   └── server.js            # Node HTTP Listener
├── BACKEND_SPEC.md          # Complete Architecture Specification
├── API_DOCUMENTATION.md     # Full REST API Endpoint Reference
├── ENVIRONMENT_SETUP.md     # Step-by-Step Local & Deployment Guide
├── README.md                # Main Project Documentation
└── package.json
```

---

## 📚 Documentation Index

- 📘 [Backend Technical Specification (`BACKEND_SPEC.md`)](file:///c:/Users/88018/Desktop/Project/assignment-11/crowdfunding-server/BACKEND_SPEC.md)
- 📗 [REST API Endpoint Reference (`API_DOCUMENTATION.md`)](file:///c:/Users/88018/Desktop/Project/assignment-11/crowdfunding-server/API_DOCUMENTATION.md)
- 📙 [Environment Setup & Installation (`ENVIRONMENT_SETUP.md`)](file:///c:/Users/88018/Desktop/Project/assignment-11/crowdfunding-server/ENVIRONMENT_SETUP.md)

---

## 🚀 Quick Start Guide

1. **Clone & Install Dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment Variables**:
   Copy `.env.example` to `.env` and fill in your MongoDB Atlas URI, JWT Secret, and Stripe Keys:
   ```bash
   cp .env.example .env
   ```

3. **Run Development Server**:
   ```bash
   npm run dev
   ```
   *API will be listening at `http://localhost:5000/api/v1`*

---

## 🔒 Security Policy

- **Client Price Isolation**: Frontend price values are strictly ignored during Stripe checkout. Credit calculations and prices are retrieved from server-side lookup tables (`creditPackages.js`).
- **No Direct Admin Registration**: Admin accounts cannot be created through public `/api/v1/auth/register` endpoints.
- **Server Authorization**: Decoded server-signed JWT claims dictate access control.
