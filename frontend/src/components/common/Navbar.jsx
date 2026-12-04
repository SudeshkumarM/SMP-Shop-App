import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { usePwa } from '../../context/PwaContext';
import SmpLogo from './SmpLogo';

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();
  const { canInstall, installLabel, triggerInstall } = usePwa();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');

  const handleSearch = (e) => {
    e.preventDefault();
    if (keyword.trim()) {
      navigate(`/products?keyword=${encodeURIComponent(keyword.trim())}`);
    } else {
      navigate('/products');
    }
  };

  const handleLogout = () => {
    const redirectUrl = logout();
    navigate(redirectUrl);
  };

  return (
    <nav
      className="navbar navbar-expand-lg sticky-top shadow-sm py-2"
      style={{
        backgroundColor: 'var(--smp-deep-navy)',
        borderBottom: '1px solid #1E3A70',
        zIndex: 1020
      }}
    >
      <div className="container">
        {/* SMP Official Brand Logo */}
        <Link to="/" className="navbar-brand d-flex align-items-center gap-2">
          <SmpLogo height={34} />
          <div className="d-none d-sm-block">
            <small className="fw-semibold d-block" style={{ fontSize: '0.68rem', letterSpacing: '0.9px', color: '#38BDF8' }}>
              OFFICIAL STORE
            </small>
          </div>
        </Link>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="navbar-search d-flex flex-grow-1 mx-lg-4 my-2 my-lg-0" style={{ maxWidth: '440px' }}>
          <div className="input-group input-group-sm">
            <input
              type="text"
              className="form-control"
              placeholder="Search products, apparel..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ fontSize: '0.9rem', padding: '8px 12px', backgroundColor: 'var(--smp-bg-surface)', borderColor: 'var(--smp-border)', color: 'var(--smp-white)' }}
            />
            <button className="btn btn-primary px-3" type="submit" aria-label="Search">
              <i className="bi bi-search"></i>
            </button>
          </div>
        </form>

        {/* Mobile Toggle */}
        <button
          className="navbar-toggler border-0"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarContent"
          aria-controls="navbarContent"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <i className="bi bi-list fs-3 text-white"></i>
        </button>

        {/* Navigation Items */}
        <div className="collapse navbar-collapse" id="navbarContent">
          <ul className="navbar-nav ms-auto align-items-lg-center gap-1 gap-lg-3">
            <li className="nav-item">
              <NavLink to="/" className={({ isActive }) => `nav-link fw-medium px-2 ${isActive ? 'text-primary fw-bold' : 'text-white'}`}>
                Home
              </NavLink>
            </li>

            <li className="nav-item">
              <NavLink to="/products" className={({ isActive }) => `nav-link fw-medium px-2 ${isActive ? 'text-primary fw-bold' : 'text-white'}`}>
                Products
              </NavLink>
            </li>

            <li className="nav-item">
              <NavLink to="/about" className={({ isActive }) => `nav-link fw-medium px-2 ${isActive ? 'text-primary fw-bold' : 'text-white'}`}>
                About
              </NavLink>
            </li>

            <li className="nav-item">
              <NavLink to="/contact" className={({ isActive }) => `nav-link fw-medium px-2 ${isActive ? 'text-primary fw-bold' : 'text-white'}`}>
                Contact
              </NavLink>
            </li>

            {/* Wishlist Link (Customer) */}
            {isAuthenticated && user?.role === 'customer' && (
              <li className="nav-item">
                <Link to="/customer/wishlist" className="nav-link text-white position-relative p-2" title="Wishlist">
                  <i className="bi bi-heart fs-5 text-danger"></i>
                </Link>
              </li>
            )}

            {/* Shopping Cart */}
            <li className="nav-item">
              <Link to="/cart" className="nav-link text-white position-relative d-flex align-items-center gap-1 p-2">
                <div className="position-relative">
                  <i className="bi bi-cart3 fs-5 text-primary"></i>
                  {itemCount > 0 && (
                    <span
                      className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger text-white"
                      style={{ fontSize: '0.68rem' }}
                    >
                      {itemCount}
                    </span>
                  )}
                </div>
                <span className="fw-semibold d-none d-lg-inline text-white">Cart</span>
              </Link>
            </li>

            {/* Top-bar PWA Install Option (Available for Guests & Signed-in Portals) */}
            {canInstall && (
              <li className="nav-item">
                <button
                  type="button"
                  onClick={triggerInstall}
                  className="btn btn-outline-info btn-sm px-3 rounded-pill fw-semibold d-inline-flex align-items-center gap-1"
                  title={installLabel}
                >
                  <i className="bi bi-download"></i>
                  <span>Install App</span>
                </button>
              </li>
            )}

            {/* User Account / Login */}
            {isAuthenticated ? (
              <li className="nav-item dropdown">
                <button
                  className="btn btn-outline-primary btn-sm dropdown-toggle rounded-pill px-3 py-1 d-flex align-items-center gap-2"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                >
                  <i className="bi bi-person-circle text-white"></i>
                  <span className="fw-medium text-white text-truncate" style={{ maxWidth: '120px' }}>
                    {user.name ? user.name.split(' ')[0] : 'Account'}
                  </span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end shadow mt-2 p-2" style={{ minWidth: '220px', backgroundColor: 'var(--smp-bg-surface)', borderColor: 'var(--smp-border)' }}>
                  <li className="px-3 py-2 border-bottom mb-1" style={{ borderColor: '#334155' }}>
                    <p className="mb-0 fw-bold text-white">Welcome, {user.name}!</p>
                    <small className="text-muted text-capitalize">{user.role} Account</small>
                  </li>

                  {user.role === 'customer' && (
                    <>
                      <li><Link to="/customer/dashboard" className="dropdown-item py-2"><i className="bi bi-speedometer2 me-2"></i>Dashboard</Link></li>
                      <li><Link to="/customer/orders" className="dropdown-item py-2"><i className="bi bi-box-seam me-2"></i>My Orders</Link></li>
                      <li><Link to="/customer/wishlist" className="dropdown-item py-2"><i className="bi bi-heart me-2"></i>Wishlist</Link></li>
                      <li><Link to="/customer/profile" className="dropdown-item py-2"><i className="bi bi-person me-2"></i>My Profile</Link></li>
                    </>
                  )}

                  {user.role === 'staff' && (
                    <>
                      <li><Link to="/go-to-smp-staff/dashboard" className="dropdown-item py-2"><i className="bi bi-speedometer2 me-2"></i>Staff Dashboard</Link></li>
                      <li><Link to="/go-to-smp-staff/billing" className="dropdown-item py-2 text-primary fw-bold"><i className="bi bi-receipt me-2"></i>POS Billing</Link></li>
                    </>
                  )}

                  {user.role === 'admin' && (
                    <>
                      <li><Link to="/go-to-smp-admin/dashboard" className="dropdown-item py-2"><i className="bi bi-speedometer2 me-2"></i>Admin Dashboard</Link></li>
                    </>
                  )}

                  {user.role === 'owner' && (
                    <>
                      <li><Link to="/go-to-smp-owner/dashboard" className="dropdown-item py-2"><i className="bi bi-speedometer2 me-2"></i>Owner Dashboard</Link></li>
                    </>
                  )}

                  {canInstall && (
                    <li>
                      <button type="button" onClick={triggerInstall} className="dropdown-item py-2 text-info">
                        <i className="bi bi-download me-2"></i>{installLabel}
                      </button>
                    </li>
                  )}
                  <li><hr className="dropdown-divider my-1" /></li>
                  <li>
                    <button onClick={handleLogout} className="dropdown-item py-2 text-danger">
                      <i className="bi bi-box-arrow-right me-2"></i>Logout
                    </button>
                  </li>
                </ul>
              </li>
            ) : (
              <>
                <li className="nav-item d-flex gap-2">
                  <Link to="/customer/login" className="btn btn-outline-primary btn-sm px-3 rounded-pill fw-medium">
                    Login
                  </Link>
                  <Link to="/customer/register" className="btn btn-primary btn-sm px-3 rounded-pill fw-medium">
                    Register
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
