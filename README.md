# Crowdfunding Platform - Server Side

The server-side application for the **Crowdfunding Platform** provides RESTful APIs, database operations, authentication, role-based authorization, contribution management, campaign management, credit purchases, withdrawals, notifications, reports, and admin controls.

The platform supports three main user roles: **Supporter, Creator, and Admin**. Each role has different permissions and protected API functionality.

---

## 🌐 Live Server

**Server URL:** `https://crowdfunding-server-six.vercel.app/`

**Client Repository:** `https://github.com/sushantarsushil-hub/crowdfunding-client`

**Server Repository:** `https://github.com/sushantarsushil-hub/crowdfunding-server`

> Replace these placeholder URLs with your actual deployed links.

---

## 🚀 Features

* JWT-based authentication
* Secure protected API routes
* Role-based authorization
* Supporter, Creator, and Admin roles
* User registration and management
* Initial credits based on user role
* Campaign creation and approval system
* Campaign update and deletion
* Contribution management
* Contribution approval and rejection
* Automatic credit refund on rejected contributions
* Campaign funding tracking
* Credit purchase management
* Stripe payment integration
* Payment history
* Creator withdrawal system
* Admin withdrawal processing
* Notification system
* Campaign reporting system
* User role management
* Pagination for supporter contributions
* imgBB image upload support
* Advanced campaign search and filtering
* MongoDB database integration
* RESTful API architecture

---

# 🛠️ Technology Stack

### Backend

* Node.js
* Express.js
* MongoDB
* MongoDB Atlas
* JWT
* dotenv
* CORS

### Authentication & Security

* JSON Web Token
* Role-Based Authorization Middleware
* Protected Routes

### Payment

* Stripe

### External Services

* imgBB
* MongoDB Atlas

---

# 📂 Project Structure

A recommended server-side project structure:

```text
crowdfunding-server/
│
├── controllers/
│   ├── authController.js
│   ├── userController.js
│   ├── campaignController.js
│   ├── contributionController.js
│   ├── paymentController.js
│   ├── withdrawalController.js
│   ├── notificationController.js
│   └── reportController.js
│
├── middleware/
│   ├── verifyToken.js
│   ├── verifyRole.js
│   └── errorHandler.js
│
├── routes/
│   ├── authRoutes.js
│   ├── userRoutes.js
│   ├── campaignRoutes.js
│   ├── contributionRoutes.js
│   ├── paymentRoutes.js
│   ├── withdrawalRoutes.js
│   ├── notificationRoutes.js
│   └── reportRoutes.js
│
├── services/
│   ├── stripeService.js
│   └── notificationService.js
│
├── config/
│   └── db.js
│
├── utils/
│   └── helpers.js
│
├── .env
├── .gitignore
├── package.json
├── server.js
└── README.md
```

> Adjust this structure according to your actual server implementation.

---

# 👥 User Roles

The API supports three roles.

## 1. Supporter

A Supporter can:

* Browse approved campaigns
* View campaign details
* Create contributions
* View personal contributions
* Purchase credits
* View payment history
* Receive notifications
* Report suspicious campaigns

Supporters receive **50 credits** when registering for the first time.

---

## 2. Creator

A Creator can:

* Create campaigns
* View personal campaigns
* Update campaigns
* Delete campaigns
* Review pending contributions
* Approve contributions
* Reject contributions
* Request withdrawals
* View withdrawal history
* Receive notifications

Creators receive **20 credits** when registering for the first time.

---

## 3. Admin

An Admin can:

* Manage users
* Update user roles
* Remove users
* Approve campaigns
* Reject campaigns
* Manage campaigns
* Process withdrawal requests
* View reports
* Suspend campaigns
* Delete reported campaigns

---

# 🔐 Authentication & Authorization

The server implements secure authentication and authorization.

### Authentication Flow

```text
User Registration / Login
          ↓
User Information Verified
          ↓
JWT Access Token Generated
          ↓
Token Sent to Client
          ↓
Client Stores Access Token
          ↓
Protected API Requests
          ↓
verifyToken Middleware
          ↓
Role Authorization
```

After successful registration or login, users receive an access token for accessing protected functionality.

---

# 🛡️ Role-Based Authorization

The server should implement separate authorization middleware for:

```text
Supporter
Creator
Admin
```

Example access flow:

```text
Request
   ↓
Verify JWT
   ↓
Get User Role
   ↓
Check Required Role
   ↓
Access Granted / Denied
```

The project specifically requires middleware-based authorization for all three roles.

---

# 🗄️ Database Collections

The server can use the following MongoDB collections:

```text
users
campaigns
contributions
payments
withdrawals
notifications
reports
```

---

# 👤 Users Collection

Example user document:

```json
{
  "_id": "user_id",
  "name": "User Name",
  "email": "user@example.com",
  "photoURL": "https://image-url.com/profile.jpg",
  "role": "supporter",
  "credits": 50,
  "createdAt": "2026-08-17T00:00:00.000Z"
}
```

### Initial Credit Rules

| Role      | Credits After Registration |
| --------- | -------------------------: |
| Supporter |                         50 |
| Creator   |                         20 |

Initial credits should only be assigned once during registration.

---

# 🚀 Campaign Management API

Creators can create campaigns with:

* Campaign title
* Campaign story
* Category
* Funding goal
* Minimum contribution
* Deadline
* Reward information
* Campaign image URL

New campaigns are created with:

```text
status = pending
```

They become visible to Supporters only after Admin approval.

---

## Example Campaign Document

```json
{
  "_id": "campaign_id",
  "campaign_title": "Build a Solar-Powered Water Pump",
  "campaign_story": "Detailed campaign description",
  "category": "Technology",
  "funding_goal": 5000,
  "minimum_contribution": 50,
  "amount_raised": 0,
  "deadline": "2026-12-31",
  "reward_info": "Supporter reward information",
  "campaign_image_url": "https://image-url.com/campaign.jpg",
  "creator_name": "Creator Name",
  "creator_email": "creator@example.com",
  "status": "pending",
  "createdAt": "2026-08-17T00:00:00.000Z"
}
```

---

# 📋 Campaign API Endpoints

| Method   | Endpoint                 | Access             | Description              |
| -------- | ------------------------ | ------------------ | ------------------------ |
| `POST`   | `/campaigns`             | Creator            | Create a campaign        |
| `GET`    | `/campaigns`             | Public / Protected | Get campaigns            |
| `GET`    | `/campaigns/:id`         | User               | Get campaign details     |
| `PATCH`  | `/campaigns/:id`         | Creator            | Update own campaign      |
| `DELETE` | `/campaigns/:id`         | Creator/Admin      | Delete campaign          |
| `GET`    | `/campaigns/top-funded`  | Public             | Get top funded campaigns |
| `PATCH`  | `/campaigns/:id/approve` | Admin              | Approve campaign         |
| `PATCH`  | `/campaigns/:id/reject`  | Admin              | Reject campaign          |

---

# 💰 Contribution Management

Supporters can create contributions for approved campaigns.

A new contribution includes:

* Campaign ID
* Campaign title
* Contribution amount
* Supporter email
* Supporter name
* Creator name
* Creator email
* Current date
* Status

New contributions are created with:

```text
status = pending
```

---

## Example Contribution Document

```json
{
  "_id": "contribution_id",
  "campaign_id": "campaign_id",
  "campaign_title": "Build a Solar-Powered Water Pump",
  "contribution_amount": 100,
  "supporter_email": "supporter@example.com",
  "supporter_name": "Supporter Name",
  "creator_name": "Creator Name",
  "creator_email": "creator@example.com",
  "status": "pending",
  "createdAt": "2026-08-17T00:00:00.000Z"
}
```

---

# ✅ Contribution Approval Logic

When a Creator approves a contribution:

```text
Pending Contribution
        ↓
Approve
        ↓
Contribution Status = approved
        ↓
Campaign Amount Raised Increases
        ↓
Notification Created
```

When a Creator rejects a contribution:

```text
Pending Contribution
        ↓
Reject
        ↓
Contribution Status = rejected
        ↓
Contribution Credits Refunded
        ↓
Notification Created
```

The required approval and rejection behavior includes updating the contribution status, increasing the campaign amount for approvals, and refunding Supporter credits for rejections.

---

# 📋 Contribution API Endpoints

| Method  | Endpoint                     | Access    | Description                        |
| ------- | ---------------------------- | --------- | ---------------------------------- |
| `POST`  | `/contributions`             | Supporter | Create contribution                |
| `GET`   | `/contributions`             | Protected | Get contributions                  |
| `GET`   | `/contributions/my`          | Supporter | Get logged-in user's contributions |
| `GET`   | `/contributions/pending`     | Creator   | Get pending contributions          |
| `PATCH` | `/contributions/:id/approve` | Creator   | Approve contribution               |
| `PATCH` | `/contributions/:id/reject`  | Creator   | Reject contribution                |

---

# 💳 Credit Purchase & Payment System

Supporters can purchase credits.

Available packages:

| Credits | Price |
| ------: | ----: |
|     100 |   $10 |
|     300 |   $25 |
|     800 |   $60 |
|    1500 |  $110 |

After successful payment:

1. Payment information is saved.
2. User credits are increased.
3. Payment becomes available in payment history.

---

## Payment API Endpoints

| Method | Endpoint                 | Access    | Description                  |
| ------ | ------------------------ | --------- | ---------------------------- |
| `POST` | `/create-payment-intent` | Supporter | Create Stripe payment intent |
| `POST` | `/payments`              | Supporter | Save successful payment      |
| `GET`  | `/payments/my`           | Supporter | Get user payment history     |

---

# 💵 Withdrawal System

Creators can withdraw campaign earnings based on:

```text
20 Credits = $1
```

The minimum withdrawal eligibility is:

```text
200 Credits = $10
```

Example:

```text
500 Raised Credits ÷ 20 = $25
```

---

## Example Withdrawal Document

```json
{
  "_id": "withdrawal_id",
  "creator_email": "creator@example.com",
  "creator_name": "Creator Name",
  "withdrawal_credit": 200,
  "withdrawal_amount": 10,
  "payment_system": "Stripe",
  "account_number": "123456789",
  "withdraw_date": "2026-08-17T00:00:00.000Z",
  "status": "pending"
}
```

---

## Withdrawal API Endpoints

| Method  | Endpoint                   | Access  | Description               |
| ------- | -------------------------- | ------- | ------------------------- |
| `POST`  | `/withdrawals`             | Creator | Create withdrawal request |
| `GET`   | `/withdrawals/my`          | Creator | Get own withdrawals       |
| `GET`   | `/withdrawals/pending`     | Admin   | Get pending withdrawals   |
| `PATCH` | `/withdrawals/:id/approve` | Admin   | Approve withdrawal        |

After Admin payment approval, the withdrawal status changes to `approved` and the Creator's raised credits are decreased accordingly.

---

# 🔔 Notification System

The server creates notifications for important platform events.

Examples include:

* Contribution approved
* Contribution rejected
* New contribution created
* Campaign approved
* Campaign rejected
* Withdrawal approved

Example notification:

```json
{
  "message": "Your contribution was approved",
  "toEmail": "supporter@example.com",
  "actionRoute": "/dashboard/supporter-home",
  "time": "2026-08-17T00:00:00.000Z"
}
```

Notifications are retrieved using the current user's email and sorted in descending order.

---

## Notification API Endpoints

| Method | Endpoint         | Access    | Description                    |
| ------ | ---------------- | --------- | ------------------------------ |
| `POST` | `/notifications` | System    | Create notification            |
| `GET`  | `/notifications` | Protected | Get current user notifications |

---

# 🚨 Report System

Supporters can report suspicious or fraudulent campaigns.

Report information may include:

* Reporter name
* Reporter email
* Campaign ID
* Campaign title
* Reason
* Report date

Admins can:

* View reports
* Suspend campaigns
* Delete campaigns

---

# 📋 Report API Endpoints

| Method  | Endpoint       | Access    | Description                   |
| ------- | -------------- | --------- | ----------------------------- |
| `POST`  | `/reports`     | Supporter | Create campaign report        |
| `GET`   | `/reports`     | Admin     | Get all reports               |
| `PATCH` | `/reports/:id` | Admin     | Update report/campaign action |

---

# 👨‍💼 User Management API

Admins can manage all users.

User information includes:

* Display name
* Email
* Profile URL
* Role
* Available credits

Admin actions:

* Delete user
* Update user role

Supported roles:

```text
admin
creator
supporter
```

---

## User API Endpoints

| Method   | Endpoint             | Access    | Description          |
| -------- | -------------------- | --------- | -------------------- |
| `GET`    | `/users`             | Admin     | Get all users        |
| `GET`    | `/users/:email`      | Protected | Get user information |
| `PATCH`  | `/users/:id/role`    | Admin     | Update user role     |
| `PATCH`  | `/users/:id/credits` | Protected | Update credits       |
| `DELETE` | `/users/:id`         | Admin     | Remove user          |

---

# 📄 Pagination

Pagination is implemented for the Supporter's **My Contributions** route.

Example query:

```text
GET /contributions/my?page=1&limit=10
```

The server can return:

```json
{
  "contributions": [],
  "currentPage": 1,
  "totalPages": 5,
  "totalContributions": 50
}
```

Pagination for My Contributions is specifically required in the project requirements.

---

# 🖼️ Image Upload Support

The server supports image URLs for:

* User profile pictures
* Campaign cover images

The project requirements include optional integration with **imgBB** for registration and campaign image uploading.

---

# 🔎 Search & Filtering

The API can support campaign filtering by:

* Search keyword
* Category
* Deadline
* Funding goal
* Status

Example:

```text
GET /campaigns?search=technology&category=Technology&status=approved
```

For advanced implementations, MongoDB aggregation can be used for efficient filtering and querying.

---

# ⚙️ Environment Variables

Create a `.env` file in the root directory.

```env
PORT=5000

MONGODB_URI=your_mongodb_atlas_connection_string

JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d

STRIPE_SECRET_KEY=your_stripe_secret_key

IMG_BB_API_KEY=your_imgbb_api_key

CLIENT_URL=http://localhost:5173
```

**Important:** Never upload your real `.env` file or secret credentials to GitHub.

---

# 📦 Installation

## 1. Clone the Repository

```bash
git clone https://github.com/your-username/crowdfunding-server.git
```

## 2. Move to the Project Directory

```bash
cd crowdfunding-server
```

## 3. Install Dependencies

```bash
npm install
```

## 4. Create Environment Variables

Create a `.env` file and add the required credentials.

## 5. Start Development Server

```bash
npm run dev
```

Or:

```bash
npm start
```

---

# 🔄 Server Workflow

```text
Client Request
      ↓
Express Route
      ↓
Authentication Middleware
      ↓
Role Authorization Middleware
      ↓
Controller
      ↓
Business Logic
      ↓
MongoDB Database
      ↓
JSON Response
```

---

# 🔒 Security Practices

The server should follow these practices:

* Keep secrets in environment variables
* Never expose database credentials
* Verify JWT before protected operations
* Check user roles before role-specific actions
* Validate request data
* Restrict unauthorized access
* Use CORS configuration carefully
* Return proper error responses
* Prevent users from modifying resources they do not own

---

# ❌ Example API Error Response

```json
{
  "success": false,
  "message": "Unauthorized access"
}
```

Example validation response:

```json
{
  "success": false,
  "message": "Invalid request data"
}
```

---

# 🌐 Deployment

Recommended deployment setup:

```text
Server      → Render
Database    → MongoDB Atlas
Frontend    → Vercel
```

Update your environment variables in the hosting platform before deploying.

The project requirements emphasize deploying both client and server applications early and recommend Vercel for the website.

---

# 🔮 Future Improvements

* Automated email notifications
* Email verification
* Password reset functionality
* Two-factor authentication
* Real-time notifications
* Advanced analytics
* Fraud detection
* Campaign recommendation system
* More payment gateways
* Redis caching
* API rate limiting
* Request logging
* Automated testing
* Swagger/OpenAPI documentation

The original project requirements also suggest automated email notifications, advanced search/filtering, and additional reporting capabilities as optional improvements.

---

# 🤝 Contributing

Contributions are welcome.

1. Fork this repository.
2. Create a new feature branch.
3. Make your changes.
4. Test the API.
5. Commit your changes.
6. Push your branch.
7. Create a Pull Request.

---

# 👨‍💻 Developer

**Sushanta Ranjan Sushil**

Frontend Developer

---

## ⭐ Support

If you like this project, please consider giving the repository a **star ⭐**.

**Built with Node.js, Express.js, MongoDB, and modern web technologies.**
