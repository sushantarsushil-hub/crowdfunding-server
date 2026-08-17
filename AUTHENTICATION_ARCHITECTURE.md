# Better Auth Architecture & JWT Adapter Specification (`AUTHENTICATION_ARCHITECTURE.md`)

This document specifies the single unified authentication and API authorization architecture for the **Crowdfunding Platform Backend**, defining how **Better Auth** functions as the primary authentication engine and how the **JWT Access Token Adapter** provides stateless API authorization for decoupled clients (Next.js, mobile apps, third-party integrations).

---

## 1. Architectural Analysis: Better Auth with JWT Adapter

### Why a JWT Adapter Layer?
Better Auth serves as the **sole primary authentication authority**, managing user credentials, Google OAuth verification, session records, and password hashing. 

However, because the Express REST API and frontend (Next.js / Vite) are completely decoupled applications, stateless API authorization via JSON Web Tokens (JWT) in the HTTP `Authorization: Bearer <token>` header provides optimal cross-origin compatibility, scalability, and stateless authorization without competing with Better Auth.

### The Single Unified Authentication Rule
- **No Second Auth System**: There is **ONE** authentication flow. Better Auth handles authentication; the backend signs an API access token derived directly from the verified Better Auth user identity.
- **Client Role Trust Prohibition**: Role information sent by client payloads is strictly ignored. The backend JWT payload signed by `JWT_SECRET` dictates the verified user identity and role.

---

## 2. JWT Access Token Specification

### 2.1 Token Obtainment Flow
1. User submits credentials or Google OAuth ID token to Better Auth endpoint (`/api/v1/auth/register`, `/api/v1/auth/login`, or `/api/v1/auth/google`).
2. Better Auth validates identity and creates/retrieves the user session.
3. The server signs a JWT access token containing minimal claims and returns it in the response payload alongside HTTP-Only session cookies.

### 2.2 Minimal Claims Payload Structure
The JWT payload contains **only** the minimum required claims necessary for API authorization:

```json
{
  "id": "66b1a1c9e84b2c1234567890",
  "email": "supporter@example.com",
  "role": "supporter",
  "iat": 1723478400,
  "exp": 1724083200
}
```

> [!IMPORTANT]
> **Strict Payload Privacy Standard**:
> The JWT payload **NEVER** contains passwords, password hashes, available credit balances, raised credit balances, financial details, or sensitive personal identifiers.

### 2.3 Cryptographic Parameters & Environment Variables
- **Signing Algorithm**: HMAC SHA-256 (`HS256`)
- **Secret Key Variable**: `JWT_SECRET` loaded from `process.env.JWT_SECRET` (never hardcoded)
- **Token Expiration**: 7 days (`JWT_EXPIRES_IN=7d`)

---

## 3. Detailed Architectural Responses to 8 Specification Requirements

### 1. How a Better Auth authenticated user obtains the API token
Upon successful authentication via Better Auth (`/api/v1/auth/login`, `/register`, or `/google`), `authService` generates a signed JWT token using `jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: '7d' })` and returns it in the JSON response payload.

### 2. What information the JWT contains
`id` (MongoDB ObjectId), `email` (lowercased email string), `role` (`supporter`, `creator`, or `admin`), `iat` (issued timestamp), and `exp` (expiration timestamp).

### 3. JWT Expiration
Default 7 days (`7d`), configurable via `JWT_EXPIRES_IN` environment variable.

### 4. Signing Algorithm
`HS256` (HMAC with SHA-256) signed using `process.env.JWT_SECRET`.

### 5. How the token is verified
`authMiddleware.protect` extracts the token from `req.headers.authorization` (`Bearer <token>`) or `req.cookies.jwt` and calls `jwt.verify(token, process.env.JWT_SECRET)`. If expired or invalid, it returns `401 Unauthorized`.

### 6. How user identity is loaded
After signature verification, `authMiddleware.protect` loads the full `User` model document from MongoDB Atlas via `User.findById(decoded.id)`. If the user no longer exists or was deleted, access is denied.

### 7. How role authorization is applied
`roleMiddleware.authorize(...allowedRoles)` compares `req.user.role` (loaded from the database/verified token) against allowed roles for the route (e.g. `authorize('admin')` or `authorize('creator')`). Access is granted only if `allowedRoles.includes(req.user.role)`.

### 8. How logout/session expiration is handled
`POST /api/v1/auth/logout` terminates the Better Auth session, clears the `jwt` HTTP-Only cookie, and instructs the client to discard the access token. Expired JWTs automatically fail signature verification.

---

## 4. End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Client as Next.js Client
    participant Auth as Better Auth Controller
    participant JWT as JWT Adapter Service
    participant MW as Auth / Role Middleware
    participant API as Business Controller

    Client->>Auth: POST /api/v1/auth/login { email, password }
    Auth->>Auth: Authenticate via Better Auth
    Auth->>JWT: Generate JWT Token (id, email, role)
    JWT-->>Client: 200 OK { token, user: { id, email, role, credits } }

    Note over Client,API: Subsequent API Request
    Client->>MW: GET /api/v1/campaigns (Header: Bearer <token>)
    MW->>MW: Verify JWT with process.env.JWT_SECRET
    MW->>MW: Check role permissions
    MW->>API: Next() -> Execute controller logic
    API-->>Client: 200 OK { success: true, data: [...] }
```
