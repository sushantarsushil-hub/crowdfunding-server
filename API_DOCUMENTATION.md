# Crowdfunding Platform - Official REST API Documentation

Welcome to the Crowdfunding Platform REST API reference documentation. This guide is tailored for frontend developers connecting to the Express backend via **Axios** or **Fetch API**.

---

## 1. Global Setup & Axios Integration Guide

### Base URL
- **Local Development**: `http://localhost:5000/api/v1` (or `/api`)
- **Production Server**: `https://api.yourdomain.com/api/v1`

### Recommended Axios Configuration
```javascript
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api/v1',
  withCredentials: true, // Required for HTTP-Only Auth Cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach Bearer JWT token if stored in localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
```

---

## 2. Standardized Response Formats

### Success Response Contract
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { ... },
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 50,
    "limit": 10
  }
}
```

### Error Response Contract
```json
{
  "success": false,
  "message": "Validation failed: Title is required",
  "errors": [
    {
      "field": "title",
      "message": "Title is required"
    }
  ]
}
```

---

## 3. Authentication Endpoints

### 3.1 Register User
- **Method**: `POST`
- **URL**: `/auth/register`
- **Auth Required**: No (Public)
- **Allowed Roles**: Public (`supporter` or `creator` only; `admin` registration is forbidden)
- **Request Headers**: `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "name": "Jane Supporter",
    "email": "jane@example.com",
    "password": "Password123!",
    "role": "supporter"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "User registered successfully with initial credits assigned",
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
      "user": {
        "id": "6a7ca123...",
        "name": "Jane Supporter",
        "email": "jane@example.com",
        "role": "supporter",
        "credits": 50,
        "raisedCredits": 0,
        "profileImage": ""
      }
    }
  }
  ```

---

### 3.2 User Login
- **Method**: `POST`
- **URL**: `/auth/login`
- **Auth Required**: No (Public)
- **Request Body**:
  ```json
  {
    "email": "jane@example.com",
    "password": "Password123!"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "User authenticated successfully",
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
      "user": {
        "id": "6a7ca123...",
        "name": "Jane Supporter",
        "email": "jane@example.com",
        "role": "supporter",
        "credits": 50,
        "raisedCredits": 0
      }
    }
  }
  ```

---

### 3.3 User Logout
- **Method**: `POST`
- **URL**: `/auth/logout`
- **Auth Required**: Yes
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Logged out successfully"
  }
  ```

---

### 3.4 Get Logged-in User Identity
- **Method**: `GET`
- **URL**: `/auth/me`
- **Auth Required**: Yes
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "6a7ca123...",
        "name": "Jane Supporter",
        "email": "jane@example.com",
        "role": "supporter",
        "credits": 50,
        "raisedCredits": 0
      }
    }
  }
  ```

---

## 4. User Endpoints

### 4.1 Get Profile Details
- **Method**: `GET`
- **URL**: `/users/me`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`, `creator`, `admin`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Profile retrieved successfully",
    "data": {
      "user": {
        "id": "6a7ca123...",
        "name": "Jane Supporter",
        "email": "jane@example.com",
        "role": "supporter",
        "credits": 50,
        "raised_credits": 0,
        "profile_image": "https://example.com/avatar.jpg"
      }
    }
  }
  ```

---

### 4.2 Update Profile
- **Method**: `PATCH`
- **URL**: `/users/me`
- **Auth Required**: Yes
- **Request Body**:
  ```json
  {
    "name": "Jane Updated Name",
    "profile_image": "https://example.com/new_avatar.jpg"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Profile updated successfully",
    "data": {
      "user": {
        "id": "6a7ca123...",
        "name": "Jane Updated Name",
        "email": "jane@example.com",
        "role": "supporter",
        "credits": 50
      }
    }
  }
  ```

---

## 5. Campaign Endpoints

### 5.1 Public Discoverable Campaigns Feed
- **Method**: `GET`
- **URL**: `/campaigns`
- **Auth Required**: No (Public)
- **Query Parameters**:
  - `search` (string): Text query matched against title, story, category
  - `category` (string): Category filter (e.g. `Technology`, `Medical`, `Education`)
  - `minGoal` (number): Minimum funding goal filter
  - `maxGoal` (number): Maximum funding goal filter
  - `deadline` (ISO date): Filter campaigns ending before this date
  - `sort` (string): `newest`, `highest_funded`, `deadline`, `funding_goal`
  - `page` (number): Page number (default: 1)
  - `limit` (number): Items per page (default: 10)
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "6a7ca456...",
        "title": "Solar Energy for Schools",
        "story": "Installing solar panels in rural schools.",
        "category": "Technology",
        "funding_goal": 2000,
        "amount_raised": 450,
        "minimum_contribution": 10,
        "deadline": "2026-09-30T00:00:00.000Z",
        "status": "approved",
        "creator_name": "John Creator",
        "image_url": "https://images.unsplash.com/photo-..."
      }
    ],
    "pagination": {
      "currentPage": 1,
      "totalPages": 3,
      "totalItems": 25,
      "limit": 10
    }
  }
  ```

---

### 5.2 Get Campaign Details by ID
- **Method**: `GET`
- **URL**: `/campaigns/:id`
- **Auth Required**: No (Public)
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "campaign": {
        "id": "6a7ca456...",
        "title": "Solar Energy for Schools",
        "story": "Full story details...",
        "category": "Technology",
        "fundingGoal": 2000,
        "amountRaised": 450,
        "status": "approved"
      }
    }
  }
  ```

---

### 5.3 Creator Submit New Campaign
- **Method**: `POST`
- **URL**: `/campaigns`
- **Auth Required**: Yes
- **Allowed Roles**: `creator`
- **Request Body**:
  ```json
  {
    "title": "Solar Energy for Schools",
    "story": "Installing solar panels in rural schools.",
    "category": "Technology",
    "fundingGoal": 2000,
    "minimumContribution": 10,
    "deadline": "2026-09-30T00:00:00.000Z",
    "rewardInfo": "Solar Badge",
    "imageUrl": "https://images.unsplash.com/photo-..."
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Campaign submitted successfully and is pending review",
    "data": {
      "campaign": {
        "id": "6a7ca456...",
        "status": "pending",
        "amountRaised": 0
      }
    }
  }
  ```

---

### 5.4 Creator Update Owned Campaign
- **Method**: `PATCH`
- **URL**: `/campaigns/:id`
- **Auth Required**: Yes
- **Allowed Roles**: `creator` (Owner only)
- **Request Body** (Only `title`, `story`, `rewardInfo`, `imageUrl` allowed):
  ```json
  {
    "title": "Solar Energy for Rural Primary Schools",
    "story": "Updated campaign story description."
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Campaign updated successfully",
    "data": { "campaign": { ... } }
  }
  ```

---

## 6. Contribution Endpoints

### 6.1 Supporter Submit Contribution
- **Method**: `POST`
- **URL**: `/contributions`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`
- **Request Body**:
  ```json
  {
    "campaignId": "6a7ca456...",
    "contributionAmount": 50,
    "message": "Best of luck with the solar project!"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Contribution submitted successfully and is pending Creator approval",
    "data": {
      "contribution": {
        "id": "6a7ca789...",
        "contributionAmount": 50,
        "status": "pending"
      }
    }
  }
  ```

---

### 6.2 Supporter List Own Contribution History
- **Method**: `GET`
- **URL**: `/contributions/my-contributions`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "contributions": [
        {
          "id": "6a7ca789...",
          "campaignTitle": "Solar Energy for Schools",
          "contributionAmount": 50,
          "status": "approved",
          "createdAt": "2026-08-12T16:00:00.000Z"
        }
      ]
    },
    "pagination": { "currentPage": 1, "totalPages": 1, "totalItems": 1, "limit": 10 }
  }
  ```

---

### 6.3 Creator Approve Pending Contribution
- **Method**: `PATCH`
- **URL**: `/contributions/:id/approve`
- **Auth Required**: Yes
- **Allowed Roles**: `creator` (Campaign Owner only)
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Contribution approved successfully. Campaign raised total updated.",
    "data": { "contribution": { "id": "6a7ca789...", "status": "approved" } }
  }
  ```

---

### 6.4 Creator Reject Pending Contribution
- **Method**: `PATCH`
- **URL**: `/contributions/:id/reject`
- **Auth Required**: Yes
- **Allowed Roles**: `creator` (Campaign Owner only)
- **Request Body**:
  ```json
  {
    "rejectionReason": "Reward out of stock"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Contribution rejected and supporter credits refunded",
    "data": { "contribution": { "id": "6a7ca789...", "status": "rejected" } }
  }
  ```

---

## 7. Stripe Credit Purchase Endpoints

### 7.1 Create Checkout Session
- **Method**: `POST`
- **URL**: `/payments/create-checkout-session`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`
- **Request Body**:
  ```json
  {
    "packageId": "credits_300"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Stripe checkout session created successfully",
    "data": {
      "sessionId": "cs_test_a1b2c3...",
      "checkoutUrl": "https://checkout.stripe.com/c/pay/cs_test_a1b2c3...",
      "packageId": "credits_300",
      "credits": 300,
      "amountUSD": 25
    }
  }
  ```

---

### 7.2 Supporter Credit Purchase History
- **Method**: `GET`
- **URL**: `/payments/my-payments`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "payments": [
        {
          "id": "6a7ca999...",
          "packageId": "credits_300",
          "credits": 300,
          "amount": 25,
          "currency": "usd",
          "status": "completed",
          "createdAt": "2026-08-12T16:30:00.000Z"
        }
      ]
    }
  }
  ```

---

## 8. Creator Withdrawal Endpoints

### 8.1 Submit Withdrawal Request
- **Method**: `POST`
- **URL**: `/withdrawals`
- **Auth Required**: Yes
- **Allowed Roles**: `creator`
- **Request Body** (Min 200 raised credits, 20 credits = $1 USD):
  ```json
  {
    "withdrawal_credit": 200,
    "payment_system": "bank_transfer",
    "account_number": "ACC_987654321"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Withdrawal request submitted successfully and is pending Admin review",
    "data": {
      "withdrawal": {
        "id": "6a7ca888...",
        "withdrawalCredits": 200,
        "withdrawalAmount": 10,
        "status": "pending"
      }
    }
  }
  ```

---

### 8.2 Creator Withdrawal Request History
- **Method**: `GET`
- **URL**: `/withdrawals/my-withdrawals`
- **Auth Required**: Yes
- **Allowed Roles**: `creator`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "withdrawals": [
        {
          "id": "6a7ca888...",
          "withdrawalCredits": 200,
          "withdrawalAmount": 10,
          "paymentSystem": "bank_transfer",
          "status": "pending",
          "createdAt": "2026-08-12T16:40:00.000Z"
        }
      ]
    }
  }
  ```

---

## 9. Notification Endpoints

### 9.1 Get User Notifications
- **Method**: `GET`
- **URL**: `/notifications`
- **Auth Required**: Yes
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "notifications": [
        {
          "id": "6a7ca777...",
          "user_id": "6a7ca123...",
          "toEmail": "jane@example.com",
          "title": "Contribution Approved! 🎉",
          "message": "Your contribution of 50 credits to Solar Energy for Schools was approved.",
          "type": "CONTRIBUTION_APPROVED",
          "read": false,
          "time": "2026-08-12T16:45:00.000Z"
        }
      ]
    },
    "pagination": { "page": 1, "limit": 10, "total": 1, "unreadCount": 1 }
  }
  ```

---

### 9.2 Mark Notification as Read
- **Method**: `PATCH`
- **URL**: `/notifications/:id/read`
- **Auth Required**: Yes
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Notification marked as read successfully",
    "data": { "notification": { "id": "6a7ca777...", "read": true } }
  }
  ```

---

### 9.3 Mark All Notifications as Read
- **Method**: `PATCH`
- **URL**: `/notifications/read-all`
- **Auth Required**: Yes
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "All notifications marked as read successfully"
  }
  ```

---

## 10. Report Endpoints

### 10.1 Submit Campaign Report
- **Method**: `POST`
- **URL**: `/reports`
- **Auth Required**: Yes
- **Allowed Roles**: `supporter`
- **Request Body**:
  ```json
  {
    "campaign_id": "6a7ca456...",
    "reason": "Suspicious documents provided in the story details."
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Campaign report submitted successfully and is pending Admin review",
    "data": {
      "report": {
        "id": "6a7ca666...",
        "campaign_id": "6a7ca456...",
        "campaign_title": "Solar Energy for Schools",
        "reporter_email": "jane@example.com",
        "status": "pending"
      }
    }
  }
  ```

---

## 11. Admin Endpoints

### 11.1 Admin Dashboard Analytics
- **Method**: `GET`
- **URL**: `/admin/dashboard-stats`
- **Auth Required**: Yes
- **Allowed Roles**: `admin`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "data": {
      "stats": {
        "totalSupporters": 150,
        "totalCreators": 45,
        "totalAdmins": 2,
        "totalAvailableUserCredits": 12500,
        "totalCreatorRaisedCredits": 8400,
        "totalPaymentsProcessed": 120,
        "totalPaymentAmountUSD": 4500,
        "pendingCampaigns": 8,
        "approvedCampaigns": 32,
        "pendingWithdrawals": 4,
        "pendingReports": 3
      }
    }
  }
  ```

---

### 11.2 Admin Manage User Roles
- **Method**: `PATCH`
- **URL**: `/admin/users/:id/role`
- **Auth Required**: Yes
- **Allowed Roles**: `admin`
- **Request Body**:
  ```json
  {
    "role": "creator"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "User role updated successfully",
    "data": { "user": { "id": "6a7ca123...", "role": "creator" } }
  }
  ```

---

### 11.3 Admin Moderation: Approve / Reject / Suspend Campaign
- **Method**: `PATCH`
- **URL**: `/admin/campaigns/:id/approve` (or `/reject`, `/suspend`)
- **Auth Required**: Yes
- **Allowed Roles**: `admin`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Campaign status updated by Admin",
    "data": { "campaign": { "id": "6a7ca456...", "status": "approved" } }
  }
  ```

---

### 11.4 Admin Moderation: Approve / Reject Withdrawal
- **Method**: `PATCH`
- **URL**: `/admin/withdrawals/:id/approve` (or `/reject`)
- **Auth Required**: Yes
- **Allowed Roles**: `admin`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Withdrawal request approved successfully",
    "data": { "withdrawal": { "id": "6a7ca888...", "status": "approved" } }
  }
  ```
