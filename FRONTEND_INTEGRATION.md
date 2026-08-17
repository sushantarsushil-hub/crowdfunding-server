# Frontend Integration Guide - Next.js + Axios + TanStack Query

This guide is the authoritative integration manual for frontend developers connecting a decoupled **Next.js (App Router / Pages Router)** application to the Crowdfunding Platform Express REST API backend.

---

## 1. Overview & Core Architecture Rules

### Environment Setup
- **Base API URL**: `http://localhost:5000/api/v1` (Development) / `https://api.yourdomain.com/api/v1` (Production)
- **Frontend App Origin**: `http://localhost:3000` or `http://localhost:5173` (Must match `FRONTEND_URL` / `CLIENT_URL` in backend `.env`).

### ⚠️ CRITICAL FINANCIAL INTEGRITY RULE
> **NEVER compute or trust financial calculations on the frontend!**
> The backend is the **single source of truth** for all monetary values, conversion rates, and credit balances.
> - **Credit Purchases**: Frontend sends ONLY `packageId` (e.g. `credits_100`). The backend calculates server-side price ($10 USD) and credit quantity (100 credits).
> - **Creator Withdrawals**: Frontend sends ONLY `withdrawal_credit` (e.g. 200). The backend strictly computes `withdrawalAmount` ($10 USD) at `20 credits = $1 USD`.
> - **Initial Credits**: Granted automatically by backend on registration (Supporter: 50, Creator: 20).
> - **Campaign Amount Raised & Creator Raised Credits**: Incremented strictly server-side upon contribution approval.

---

## 2. Authentication Architecture & Setup

### Authentication Mechanism
- **Primary Auth**: Better Auth / JWT Session system.
- **Cookies Required**: **Yes**. HTTP-Only authentication cookie (`token` or `better-auth.session_token`).
- **Authorization Header Required**: **Yes**. `Authorization: Bearer <token>` for API request fallback.
- **JWT Payload Format**:
  ```json
  {
    "id": "6a7ca123456789...",
    "email": "user@example.com",
    "role": "supporter", // 'supporter' | 'creator' | 'admin'
    "iat": 1786550000,
    "exp": 1787154800
  }
  ```
- **CORS & Credentials**:
  - Axios MUST configure `withCredentials: true`.
  - Backend CORS explicitly allows `FRONTEND_URL` origin with `Access-Control-Allow-Credentials: true`.

---

## 3. Axios & TanStack Query Setup

### A. Centralized Axios Client (`src/lib/apiClient.ts`)
```typescript
import axios from 'axios';

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1',
  withCredentials: true, // Crucial for HTTP-Only Auth Cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor to attach Bearer JWT token from localStorage/state if available
apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Global response interceptor for handling 401 Unauthorized redirect
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      // Clear expired auth session
      localStorage.removeItem('token');
      // Redirect to login page if on protected route
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login?expired=true';
      }
    }
    return Promise.reject(error);
  }
);
```

---

## 4. Auth Workflows (Login, Registration, Google OAuth, Session)

### A. Registration Flow (React Hook Form + Axios)
```typescript
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/apiClient';

interface RegisterData {
  name: string;
  email: string;
  password: string;
  role: 'supporter' | 'creator'; // Public registration as Admin is forbidden!
}

export const useRegisterMutation = () => {
  return useMutation({
    mutationFn: async (data: RegisterData) => {
      const response = await apiClient.post('/auth/register', data);
      return response.data;
    },
    onSuccess: (data) => {
      if (data.data?.token) {
        localStorage.setItem('token', data.data.token);
      }
    },
  });
};
```

### B. Login Flow
```typescript
export const useLoginMutation = () => {
  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const response = await apiClient.post('/auth/login', credentials);
      return response.data;
    },
    onSuccess: (data) => {
      if (data.data?.token) {
        localStorage.setItem('token', data.data.token);
      }
    },
  });
};
```

### C. Google OAuth Flow
- Trigger browser redirect to `/api/v1/auth/google`.
- The backend handles Google OAuth consent, sets the HTTP-Only cookie, and redirects back to `${FRONTEND_URL}/dashboard?auth=success`.

### D. Logout Flow & Session Checking
```typescript
export const useLogoutMutation = () => {
  return useMutation({
    mutationFn: async () => {
      await apiClient.post('/auth/logout');
      localStorage.removeItem('token');
    },
  });
};

// Session retrieval hook via TanStack Query
export const useAuthSession = () => {
  return useQuery({
    queryKey: ['authSession'],
    queryFn: async () => {
      const response = await apiClient.get('/auth/me');
      return response.data.data.user;
    },
    retry: false,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
};
```

---

## 5. Feature Integration & TanStack Query Examples

### A. Campaign Search & Discoverability (Public)
```typescript
interface CampaignQueryParams {
  search?: string;
  category?: string;
  minGoal?: number;
  maxGoal?: number;
  sort?: 'newest' | 'highest_funded' | 'deadline' | 'funding_goal';
  page?: number;
  limit?: number;
}

export const useCampaignsQuery = (params: CampaignQueryParams) => {
  return useQuery({
    queryKey: ['campaigns', params],
    queryFn: async () => {
      const response = await apiClient.get('/campaigns', { params });
      return response.data; // { success: true, data: [...], pagination: { currentPage, totalPages, totalItems, limit } }
    },
    keepPreviousData: true,
  });
};
```

### B. Supporter Contribution Creation
```typescript
export const useCreateContributionMutation = () => {
  return useMutation({
    mutationFn: async (payload: { campaignId: string; contributionAmount: number; message?: string }) => {
      const response = await apiClient.post('/contributions', payload);
      return response.data;
    },
  });
};
```

### C. Stripe Credit Purchase System
> ⚠️ **Server-Side Pricing**: Pass ONLY `packageId` (`credits_100`, `credits_300`, `credits_800`, `credits_1500`).
```typescript
export const useCreateCheckoutSessionMutation = () => {
  return useMutation({
    mutationFn: async (packageId: string) => {
      const response = await apiClient.post('/payments/create-checkout-session', { packageId });
      return response.data.data; // { checkoutUrl, sessionId, credits, amountUSD }
    },
    onSuccess: (data) => {
      // Redirect to Stripe Checkout Hosted Page
      window.location.href = data.checkoutUrl;
    },
  });
};
```

### D. Creator Withdrawal Request
> ⚠️ **Server-Side Valuation**: Pass `withdrawal_credit` (minimum 200). Payout USD is computed automatically by backend.
```typescript
export const useRequestWithdrawalMutation = () => {
  return useMutation({
    mutationFn: async (payload: { withdrawal_credit: number; payment_system: string; account_number: string }) => {
      const response = await apiClient.post('/withdrawals', payload);
      return response.data;
    },
  });
};
```

### E. Notifications Feed Hook
```typescript
export const useNotificationsQuery = (page = 1) => {
  return useQuery({
    queryKey: ['notifications', page],
    queryFn: async () => {
      const response = await apiClient.get('/notifications', { params: { page, limit: 10 } });
      return response.data;
    },
  });
};
```

### F. Campaign Reporting
```typescript
export const useReportCampaignMutation = () => {
  return useMutation({
    mutationFn: async (payload: { campaign_id: string; reason: string }) => {
      const response = await apiClient.post('/reports', payload);
      return response.data;
    },
  });
};
```

### G. Admin Moderation & Dashboard Hooks
```typescript
export const useAdminDashboardStats = () => {
  return useQuery({
    queryKey: ['adminDashboardStats'],
    queryFn: async () => {
      const response = await apiClient.get('/admin/dashboard-stats');
      return response.data.data.stats;
    },
  });
};

export const useAdminApproveCampaign = () => {
  return useMutation({
    mutationFn: async (campaignId: string) => {
      const response = await apiClient.patch(`/admin/campaigns/${campaignId}/approve`);
      return response.data;
    },
  });
};
```

---

## 6. Error Handling Contract for React Hook Form

When API requests return `400`, `422`, `403`, or `409` errors:
```json
{
  "success": false,
  "message": "Validation failed: Title is required",
  "errors": [
    { "field": "title", "message": "Title is required" }
  ]
}
```

### Mapping Backend Errors to React Hook Form `setError`
```typescript
const onSubmit = (formData: FormValues) => {
  mutation.mutate(formData, {
    onError: (error: any) => {
      const backendErrors = error.response?.data?.errors;
      if (Array.isArray(backendErrors)) {
        backendErrors.forEach((err) => {
          form.setError(err.field as any, {
            type: 'server',
            message: err.message,
          });
        });
      } else {
        toast.error(error.response?.data?.message || 'An unexpected error occurred.');
      }
    },
  });
};
```
