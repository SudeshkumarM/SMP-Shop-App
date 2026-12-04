# SMP Shop App

### Multi-Branch Retail, POS Billing & E-Commerce Platform

[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-v18.3-blue.svg)](https://react.dev/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB%20Atlas-test-brightgreen.svg)](https://www.mongodb.com/)
[![Bootstrap 5](https://img.shields.io/badge/Bootstrap-5.3-purple.svg)](https://getbootstrap.com/)

---

## 1. Project Overview

**SMP Shop App** is a full-stack multi-shop and branch-scoped retail operations and e-commerce platform. It unifies consumer online shopping, branch-wise category & inventory management, barcode/QR-enabled counter POS billing, multi-format thermal & A4 receipt printing, Excel/PDF reporting, and owner P&L auditing into a single Express + React application deployable as one unified Vercel project.

---

## 2. Technology Stack

- **Frontend**: React 18, Vite 5, React Router DOM v6, Bootstrap 5.3 + Bootstrap Icons, custom responsive CSS Grid/Flexbox tokens (`frontend/src/index.css`), Axios, Recharts, `jsbarcode`, `qrcode`, `jspdf`, `jspdf-autotable`, `xlsx`.
- **Backend**: Node.js, Express.js REST API, Mongoose ODM, `bcryptjs`, `jsonwebtoken` (JWT), `express-rate-limit`, `multer`, `cloudinary` (production media upload), `nodemailer` (SMTP recovery links), `socket.io` (real-time local updates).
- **Database**: MongoDB Atlas cluster `SMP-Shop-Cluster`, using the `test` database across local development and Vercel production (`backend/config/db.js`).
- **PWA**: Circular SMP branding (`frontend/public/images/smp-logo.png`, square icons), service worker (`frontend/public/sw.js`), and role-specific web manifests (`manifest.webmanifest`, `manifest-staff.webmanifest`, `manifest-admin.webmanifest`, `manifest-owner.webmanifest`).

---

## 3. Portals & Direct URL Directory

### Storefront & Customer Portal
- Public Catalog & Pages: `/`, `/products`, `/product/:id`, `/cart`, `/about`, `/contact`
- Auth & Recovery: `/customer/register`, `/customer/login`, `/customer/forgot-password`, `/reset-password/:token`
- Customer Workspace: `/customer/dashboard`, `/customer/orders`, `/customer/wishlist`, `/customer/profile`, `/customer/checkout`, `/customer/payment`, `/customer/help`

### Staff POS Portal (`/go-to-smp-staff/*`)
- Login: `/go-to-smp-staff/login`
- Workspace: `/go-to-smp-staff/dashboard`, `/go-to-smp-staff/billing`, `/go-to-smp-staff/billing-history`, `/go-to-smp-staff/customers`, `/go-to-smp-staff/products`, `/go-to-smp-staff/orders`, `/go-to-smp-staff/profile`, `/go-to-smp-staff/help`

### Admin Console (`/go-to-smp-admin/*`)
- Login: `/go-to-smp-admin/login`
- Workspace: `/go-to-smp-admin/dashboard`, `/go-to-smp-admin/categories`, `/go-to-smp-admin/products`, `/go-to-smp-admin/inventory`, `/go-to-smp-admin/barcodes`, `/go-to-smp-admin/qr-codes`, `/go-to-smp-admin/scanner-settings`, `/go-to-smp-admin/billing`, `/go-to-smp-admin/complete-bill-history`, `/go-to-smp-admin/customers`, `/go-to-smp-admin/staff`, `/go-to-smp-admin/orders`, `/go-to-smp-admin/offers`, `/go-to-smp-admin/delivery-settings`, `/go-to-smp-admin/gst-settings`, `/go-to-smp-admin/whatsapp-settings`, `/go-to-smp-admin/reports`, `/go-to-smp-admin/settings`, `/go-to-smp-admin/help`

### Owner Portal (`/go-to-smp-owner/*`)
- Login: `/go-to-smp-owner/login`
- Oversight & CRUD: `/go-to-smp-owner/dashboard`, `/go-to-smp-owner/shops`, `/go-to-smp-owner/branches`, `/go-to-smp-owner/admins`, `/go-to-smp-owner/staff`, `/go-to-smp-owner/customers`, `/go-to-smp-owner/categories`, `/go-to-smp-owner/products`, `/go-to-smp-owner/inventory`, `/go-to-smp-owner/billing`, `/go-to-smp-owner/complete-bill-history`, `/go-to-smp-owner/orders`, `/go-to-smp-owner/investments`, `/go-to-smp-owner/expenses`, `/go-to-smp-owner/profits`, `/go-to-smp-owner/reports`, `/go-to-smp-owner/whatsapp-settings`, `/go-to-smp-owner/settings`, `/go-to-smp-owner/help`

---

## 4. Key Features & Architecture

- **Responsive Design & Product Grids**: Adapts across Desktop/Laptop (multi-column product grid), Tablet (`768px–991px`, 3 products per row), and Mobile (`<768px`, 2 products per row) with collapsible portal sidebars, circular SMP logo medallions, and mobile-safe tables/modals without horizontal scrolling.
- **Authentication & Verification**:
  - Role-separated JWT login (`customer`, `staff`, `admin`, `owner`) with a 2-second circular SMP logo splash upon verified sign-in/registration.
  - **2-Step Customer Registration**: Displays a backend-generated, HMAC-signed, single-use **6-digit visual CAPTCHA SVG challenge** (`/api/auth/customer/registration-challenge`) with Refresh Code, expiry, and attempt limiting. No registration SMS/email OTP is required.
  - **Password Recovery**: Supports single-use hashed email reset links (`/reset-password/:token` via SMTP) and configured SMS OTP recovery.
  - **Customer System Availability**: Admin/Owner can temporarily close customer access with a mandatory displayed maintenance reason (`/api/settings/customer-system`).
- **Branch-Wise Catalog & Store Management**:
  - Mandatory branch selection in Category Management (`Shop` + `Branch` scoped compound unique slug index); same category names are permitted across different branches and rejected within the same branch.
  - Full Store & Branch CRUD (create, view, edit, update, activate, deactivate, and dependency-safe delete).
  - Full Staff, Admin, and Customer account management (edit, activate/deactivate, password reset, and safe deletion that protects Owner and primary administrator accounts).
- **POS Billing, Calculations & Printer Compatibility**:
  - Decimal-accurate currency rounding (`backend/utils/billingCalculations.js`) verified server-side alongside stock decrement, discounts (`Flat ₹` or `% Percent`), CGST/SGST split, delivery charges, and cash change calculations.
  - Supports USB/Bluetooth/Camera barcode & Product QR scanning (`CODE128`, `EAN13`, `EAN8`, `UPCA`, `UPCE`, `CODE39`, managed `QRCode` payloads).
  - Invoice Preview & Printing supports **58mm Thermal**, **80mm Thermal**, **A4 Standard**, high-resolution PDF export (`jsPDF` + `autoTable`), OS-paired USB/Network/Bluetooth printing (`@page` rules), and optional Web Bluetooth ESC/POS printing when supported by browser/hardware.
  - Optional Staff POS `"Share Available Offers with Customer"` switch respects customer promotional opt-outs, prevents duplicate sends per bill, and never reports `"Sent"` without live provider confirmation.
- **Reporting & Exports**: Dual **Excel (`.xlsx`)** and **PDF (`.pdf`)** downloads across Owner, Admin, Staff, and Customer views.

---

## 5. Installation & Local Development

### 1. Install Dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment Variables (`backend/.env`)
Required variables:
- `MONGO_URI` – MongoDB Atlas connection string pointing to `/test`
- `JWT_SECRET` – Secret key (32+ chars) for JWT auth tokens
- `CAPTCHA_HASH_SECRET` – HMAC secret (32+ chars) for 6-digit registration verification challenges

Optional integrations (needed for live external delivery):
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `FRONTEND_URL` – Password reset emails
- `OTP_HASH_SECRET`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_OTP_VARIABLE` – Mobile recovery OTP
- `SMS_API_URL`, `SMS_API_KEY` – Live POS offer/bill SMS gateway
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` – Production image uploads
- `OWNER_SETUP_TOKEN` – Protected initial owner bootstrap token

### 3. Run Locally
```bash
npm run dev
```
- Backend runs on `http://localhost:5000`
- Frontend Vite dev server runs on `http://localhost:5172` (proxying `/api` to backend)

### 4. Run Tests & Production Build
```bash
node --test backend/test/*.test.js
npm run build
```

---

## 6. Deployment (Single Vercel Project)

Root [vercel.json](vercel.json) builds `frontend` (`dist/`) and routes all `/api/*` requests to [api/index.js](api/index.js) on the same domain. Add the `backend/.env` keys to Vercel Environment Variables before deploying.
