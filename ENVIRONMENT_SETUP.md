# Environment Setup & Deployment Guide (`ENVIRONMENT_SETUP.md`)

This guide details the complete environment setup, API keys, database provisioning, and local development setup for the **Crowdfunding Platform Backend REST API**.

---

## 1. Prerequisites

Ensure you have the following installed on your developer machine:
- **Node.js**: `v20.x` or higher (LTS recommended)
- **npm**: `v10.x` or higher
- **MongoDB Atlas**: An active MongoDB Atlas account and cluster
- **Stripe Account**: A Stripe account (Developer Test Mode enabled)
- **Google Cloud Console Account**: For OAuth Client ID generation (if using Google Auth)

---

## 2. Environment Variables Specification (`.env`)

Create a `.env` file in the project root directory (`/crowdfunding-server/.env`). You can base it on `.env.example`.

```env
# Server Setup & Environment
NODE_ENV=production
PORT=5000
FRONTEND_URL=https://your-crowdfunding-app.com
BETTER_AUTH_URL=https://api.your-crowdfunding-app.com

# Database Connection (MongoDB Atlas)
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/crowdfunding_db?retryWrites=true&w=majority

# Authentication Secrets & OAuth Credentials
BETTER_AUTH_SECRET=your_better_auth_secret_key_minimum_32_characters_long
JWT_SECRET=your_jwt_access_secret_key_minimum_32_characters_long
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Stripe Payment Gateway Credentials
STRIPE_SECRET_KEY=sk_live_your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_stripe_webhook_secret
```

---

## 3. Provider Setup Steps

### 3.1 MongoDB Atlas Provisioning
1. Log into [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Create a new database named `crowdfunding_db`.
3. Create a database user with Read and Write permissions.
4. Add your current IP address (or `0.0.0.0/0` for development) to the Network Access IP Whitelist.
5. Copy the connection URI string and place it into `MONGODB_URI` in `.env`.

### 3.2 Stripe Integration Setup
1. Log into your [Stripe Dashboard](https://dashboard.stripe.com/).
2. Navigate to **Developers -> API keys** and copy your **Secret Key** (`sk_test_...`) into `STRIPE_SECRET_KEY`.
3. For local Stripe Webhooks:
   - Install the Stripe CLI.
   - Run `stripe login`.
   - Run `stripe listen --forward-to localhost:5000/api/v1/payments/webhook`.
   - Copy the printed webhook signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.

### 3.3 Google OAuth Client Setup
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project and configure the **OAuth consent screen**.
3. Create an **OAuth 2.0 Client ID** credential (Application type: Web Application).
4. Add `http://localhost:5173` to Authorized JavaScript Origins.
5. Copy the Client ID to `GOOGLE_CLIENT_ID` in `.env`.

---

## 4. Local Installation & Startup Instructions

1. **Clone the repository & enter server directory**:
   ```bash
   cd crowdfunding-server
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Verify Environment Variables**:
   Ensure `.env` exists in the root directory.

4. **Start the server in Development Mode**:
   ```bash
   npm run dev
   ```
   *The server will start at `http://localhost:5000/api/v1` and log successful MongoDB Atlas connection.*

5. **Start Production Mode**:
   ```bash
   npm start
   ```

---

## 5. Security & Deployment Best Practices

- **Never commit `.env`**: Ensure `.env` remains listed inside `.gitignore`.
- **Enforce HTTPS in Production**: Set `NODE_ENV=production` and ensure your deployment platform (e.g., Render, Railway, AWS) terminates TLS/SSL correctly.
- **Rotate Secrets**: Regularly rotate `JWT_SECRET`, `BETTER_AUTH_SECRET`, and Stripe API Keys.
