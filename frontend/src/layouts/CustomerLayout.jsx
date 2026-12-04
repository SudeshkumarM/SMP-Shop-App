import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import Sidebar from '../components/common/Sidebar';
import { useCart } from '../context/CartContext';

const CustomerLayout = ({ children, fluid = false }) => {
  const { itemCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="d-flex flex-column min-vh-100" style={{ backgroundColor: 'var(--smp-bg-primary)' }}>
      <Navbar />
      {mobileOpen && (
        <button
          type="button"
          className="portal-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-label="Close customer menu"
        />
      )}
      <div
        className={`${fluid ? 'container-fluid px-3 px-lg-4 mx-auto' : 'container'} py-4 flex-grow-1 customer-layout-content`}
        style={fluid ? { maxWidth: '1480px' } : undefined}
      >
        <div className="d-lg-none mb-3">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm rounded-pill px-3 d-inline-flex align-items-center gap-2 fw-semibold"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Customer Menu"
            aria-expanded={mobileOpen}
          >
            <i className="bi bi-layout-sidebar-inset"></i>
            <span>Customer Menu</span>
          </button>
        </div>
        <div className="row g-4">
          <div className="col-lg-3 customer-sidebar-col">
            <Sidebar module="customer" mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
          </div>
          <div className="col-lg-9 col-12 customer-sidebar-main">
            {children || <Outlet />}
          </div>
        </div>
      </div>
      <Footer />
      <nav className="customer-mobile-nav d-lg-none" aria-label="Customer navigation">
        <NavLink to="/customer/dashboard" end className={({ isActive }) => `customer-mobile-nav-link${isActive ? ' active' : ''}`}>
          <i className="bi bi-house-door"></i><span>Home</span>
        </NavLink>
        <NavLink to="/products" className={({ isActive }) => `customer-mobile-nav-link${isActive ? ' active' : ''}`}>
          <i className="bi bi-shop"></i><span>Shop</span>
        </NavLink>
        <NavLink to="/cart" className={({ isActive }) => `customer-mobile-nav-link${isActive ? ' active' : ''}`}>
          <span className="customer-mobile-nav-icon">
            <i className="bi bi-bag"></i>
            {itemCount > 0 && <span className="customer-mobile-nav-badge">{itemCount}</span>}
          </span>
          <span>Cart</span>
        </NavLink>
        <NavLink to="/customer/orders" className={({ isActive }) => `customer-mobile-nav-link${isActive ? ' active' : ''}`}>
          <i className="bi bi-box-seam"></i><span>Orders</span>
        </NavLink>
        <NavLink to="/customer/profile" className={({ isActive }) => `customer-mobile-nav-link${isActive ? ' active' : ''}`}>
          <i className="bi bi-person"></i><span>Profile</span>
        </NavLink>
      </nav>
    </div>
  );
};

export default CustomerLayout;
