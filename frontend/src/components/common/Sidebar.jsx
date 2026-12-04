import React from 'react';
import { NavLink, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePwa } from '../../context/PwaContext';
import SmpLogo from './SmpLogo';

const Sidebar = ({ module, mobileOpen = false, onClose }) => {
  const { user, logout } = useAuth();
  const { canInstall, installLabel, triggerInstall } = usePwa();
  const navigate = useNavigate();

  const handleLogout = () => {
    const redirectUrl = logout();
    navigate(redirectUrl);
  };

  const getLinks = () => {
    if (module === 'staff') {
      return [
        { to: '/go-to-smp-staff/dashboard', icon: 'bi-speedometer2', label: 'Dashboard' },
        { to: '/go-to-smp-staff/billing', icon: 'bi-receipt-cutoff', label: 'New Billing (POS)', badge: 'Active POS' },
        { to: '/go-to-smp-staff/billing-history', icon: 'bi-clock-history', label: 'Billing History' },
        { to: '/go-to-smp-staff/customers', icon: 'bi-people', label: 'Customer Directory' },
        { to: '/go-to-smp-staff/products', icon: 'bi-upc-scan', label: 'Product Stock Check' },
        { to: '/go-to-smp-staff/orders', icon: 'bi-box-seam', label: 'Order Processing' },
        { to: '/go-to-smp-staff/profile', icon: 'bi-person-badge', label: 'My Profile' },
        { to: '/go-to-smp-staff/help', icon: 'bi-question-diamond', label: 'Help & Manual' }
      ];
    }

    if (module === 'admin') {
      return [
        { to: '/go-to-smp-admin/dashboard', icon: 'bi-speedometer2', label: 'Admin Dashboard' },
        { to: '/go-to-smp-admin/complete-bill-history', icon: 'bi-journal-text', label: 'Complete Bill History', badge: 'History' },
        { to: '/go-to-smp-admin/barcodes', icon: 'bi-upc', label: 'Barcode Management' },
        { to: '/go-to-smp-admin/qr-codes', icon: 'bi-qr-code-scan', label: 'QR Code Management' },
        { to: '/go-to-smp-admin/scanner-settings', icon: 'bi-upc-scan', label: 'Scanner Settings' },
        { to: '/go-to-smp-admin/categories', icon: 'bi-grid-fill', label: 'Category Taxonomy' },
        { to: '/go-to-smp-admin/products', icon: 'bi-tags-fill', label: 'Product Catalog' },
        { to: '/go-to-smp-admin/inventory', icon: 'bi-boxes', label: 'Inventory & Stock' },
        { to: '/go-to-smp-admin/billing', icon: 'bi-receipt-cutoff', label: 'Billing Counter' },
        { to: '/go-to-smp-admin/customers', icon: 'bi-people-fill', label: 'Customer Management' },
        { to: '/go-to-smp-admin/staff', icon: 'bi-person-workspace', label: 'Staff Management' },
        { to: '/go-to-smp-admin/orders', icon: 'bi-cart-check-fill', label: 'Order Management' },
        { to: '/go-to-smp-admin/whatsapp-settings', icon: 'bi-whatsapp', label: 'WhatsApp Settings' },
        { to: '/go-to-smp-admin/delivery-settings', icon: 'bi-truck', label: 'Delivery Settings' },
        { to: '/go-to-smp-admin/gst-settings', icon: 'bi-file-earmark-ruled', label: 'GST Settings' },
        { to: '/go-to-smp-admin/offers', icon: 'bi-megaphone-fill', label: 'Offers & Campaigns' },
        { to: '/go-to-smp-admin/reports', icon: 'bi-graph-up-arrow', label: 'Reports & Analytics' },
        { to: '/go-to-smp-admin/help', icon: 'bi-book-half', label: 'Admin Help Guide' },
        { to: '/go-to-smp-admin/settings', icon: 'bi-gear-fill', label: 'Store Settings' }
      ];
    }

    if (module === 'owner') {
      return [
        { to: '/go-to-smp-owner/dashboard', icon: 'bi-pie-chart-fill', label: 'Owner Overview' },
        { to: '/go-to-smp-owner/complete-bill-history', icon: 'bi-journal-text', label: 'Complete Bill History', badge: 'Audit' },
        { to: '/go-to-smp-owner/barcodes', icon: 'bi-upc', label: 'Barcode Management' },
        { to: '/go-to-smp-owner/qr-codes', icon: 'bi-qr-code-scan', label: 'QR Code Management' },
        { to: '/go-to-smp-owner/scanner-settings', icon: 'bi-upc-scan', label: 'Scanner Settings' },
        { to: '/go-to-smp-owner/categories', icon: 'bi-grid-fill', label: 'Category Taxonomy' },
        { to: '/go-to-smp-owner/shops', icon: 'bi-shop-window', label: 'Store Management' },
        { to: '/go-to-smp-owner/branches', icon: 'bi-building', label: 'Branches' },
        { to: '/go-to-smp-owner/admins', icon: 'bi-shield-shaded', label: 'Admin Accounts' },
        { to: '/go-to-smp-owner/staff', icon: 'bi-person-workspace', label: 'Staff Oversight' },
        { to: '/go-to-smp-owner/customers', icon: 'bi-people-fill', label: 'Customer Accounts' },
        { to: '/go-to-smp-owner/products', icon: 'bi-tags-fill', label: 'Product Catalog' },
        { to: '/go-to-smp-owner/inventory', icon: 'bi-boxes', label: 'Inventory & Stock' },
        { to: '/go-to-smp-owner/billing', icon: 'bi-receipt', label: 'Billing Oversight' },
        { to: '/go-to-smp-owner/orders', icon: 'bi-cart-check-fill', label: 'Order Management' },
        { to: '/go-to-smp-owner/whatsapp-settings', icon: 'bi-whatsapp', label: 'WhatsApp Gateway' },
        { to: '/go-to-smp-owner/investments', icon: 'bi-bank', label: 'Investments' },
        { to: '/go-to-smp-owner/expenses', icon: 'bi-cash-coin', label: 'Operating Expenses' },
        { to: '/go-to-smp-owner/profits', icon: 'bi-currency-rupee', label: 'Profit & Loss (P&L)', badge: 'P&L' },
        { to: '/go-to-smp-owner/reports', icon: 'bi-file-earmark-bar-graph-fill', label: 'Master Reports' },
        { to: '/go-to-smp-owner/settings', icon: 'bi-sliders', label: 'Master Settings' },
        { to: '/go-to-smp-owner/help', icon: 'bi-question-diamond-fill', label: 'Owner Help Manual' }
      ];
    }

    // Customer
    return [
      { to: '/customer/dashboard', icon: 'bi-speedometer2', label: 'Dashboard' },
      { to: '/products', icon: 'bi-shop', label: 'Browse Products' },
      { to: '/customer/orders', icon: 'bi-box-seam', label: 'My Orders' },
      { to: '/customer/wishlist', icon: 'bi-heart', label: 'Wishlist' },
      { to: '/customer/profile', icon: 'bi-person', label: 'Profile & Addresses' },
      { to: '/customer/help', icon: 'bi-question-circle', label: 'Help & Support' }
    ];
  };

  const links = getLinks();

  const getModuleBadgeColor = () => {
    if (module === 'owner') return '#B91C1C';
    if (module === 'admin') return '#2563EB';
    if (module === 'staff') return '#059669';
    return '#2563EB';
  };

  return (
    <aside
      className={`d-flex flex-column flex-shrink-0 p-3 shadow-sm portal-sidebar ${module === 'customer' ? 'customer-sidebar' : ''} ${mobileOpen ? 'portal-sidebar-open' : ''}`}
      style={{
        width: '260px',
        height: '100vh',
        position: 'sticky',
        top: 0,
        backgroundColor: 'var(--smp-deep-navy)',
        borderRight: '1px solid #1E3A70',
        zIndex: 1040
      }}
    >
      {/* Brand & Mobile Close */}
      <div className="d-flex align-items-center justify-content-between mb-3 px-1">
        <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none">
          <SmpLogo height={30} />
        </Link>
        {onClose && (
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary d-lg-none text-white border-0"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <i className="bi bi-x-lg"></i>
          </button>
        )}
      </div>

      {/* User greeting */}
      <div
        className="d-flex align-items-center gap-2 p-2 mb-3 rounded-3"
        style={{
          backgroundColor: 'var(--smp-bg-surface)',
          border: '1px solid var(--smp-border)'
        }}
      >
        <div
          className="text-white rounded-circle p-2 d-flex align-items-center justify-content-center"
          style={{ width: '34px', height: '34px', backgroundColor: getModuleBadgeColor() }}
        >
          <i className="bi bi-person-fill"></i>
        </div>
        <div className="overflow-hidden">
          <div className="fw-bold text-white text-truncate" style={{ fontSize: '0.85rem' }}>
            {user?.name || 'Authorized User'}
          </div>
          <span
            className="badge text-uppercase px-2 py-0 text-white"
            style={{ fontSize: '0.62rem', backgroundColor: getModuleBadgeColor() }}
          >
            {module} Portal
          </span>
        </div>
      </div>

      {/* Navigation links */}
      <ul className="nav nav-pills flex-column mb-auto gap-1" style={{ overflowY: 'auto', flex: 1 }}>
        {links.map((link) => (
          <li className="nav-item" key={link.to}>
            <NavLink
              to={link.to}
              onClick={() => { if (onClose) onClose(); }}
              className={({ isActive }) =>
                `nav-link sidebar-link d-flex align-items-center justify-content-between py-2 px-3 rounded-2 fw-medium ${
                  isActive ? 'active' : ''
                }`
              }
              style={{ fontSize: '0.84rem' }}
            >
              <div className="d-flex align-items-center gap-2">
                <i className={`bi ${link.icon} fs-6`}></i>
                <span>{link.label}</span>
              </div>
              {link.badge && (
                <span
                  className="badge rounded-pill"
                  style={{
                    fontSize: '0.62rem',
                    backgroundColor: '#2563EB',
                    color: '#FFFFFF'
                  }}
                >
                  {link.badge}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>

      <hr className="my-2" style={{ borderColor: '#1E3A70' }} />

      {/* Role-Based Install App & Logout */}
      <div className="d-flex flex-column gap-2">
        {canInstall && (
          <button
            type="button"
            onClick={triggerInstall}
            className="btn btn-outline-info btn-sm w-100 rounded-2 d-flex align-items-center justify-content-center gap-2 fw-semibold"
          >
            <i className="bi bi-download"></i>
            <span>{installLabel}</span>
          </button>
        )}
        <button
          onClick={handleLogout}
          className="btn btn-outline-danger btn-sm w-100 rounded-2 d-flex align-items-center justify-content-center gap-2 fw-semibold"
        >
          <i className="bi bi-box-arrow-left"></i>
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
