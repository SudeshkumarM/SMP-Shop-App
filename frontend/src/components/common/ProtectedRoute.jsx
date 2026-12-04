import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ allowedRoles = [], children }) => {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="d-flex align-items-center justify-content-center vh-100" style={{ backgroundColor: 'var(--smp-bg-primary)' }}>
        <div className="text-center">
          <div className="spinner-border text-primary mb-3" role="status" style={{ width: '3rem', height: '3rem' }}>
            <span className="visually-hidden">Loading...</span>
          </div>
          <div className="fw-semibold text-white">Verifying Secure Access...</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect strictly to the exact module login page matching the URL path
    if (location.pathname.startsWith('/go-to-smp-owner') || location.pathname.startsWith('/owner')) {
      return <Navigate to="/go-to-smp-owner/login" state={{ from: location }} replace />;
    }
    if (location.pathname.startsWith('/go-to-smp-admin') || location.pathname.startsWith('/admin')) {
      return <Navigate to="/go-to-smp-admin/login" state={{ from: location }} replace />;
    }
    if (location.pathname.startsWith('/go-to-smp-staff') || location.pathname.startsWith('/staff')) {
      return <Navigate to="/go-to-smp-staff/login" state={{ from: location }} replace />;
    }
    return <Navigate to="/customer/login" state={{ from: location }} replace />;
  }

  // Master Owner has super access to all internal resources
  if (user.role === 'owner') {
    return children;
  }

  // Role authorization check
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    if (user.role === 'staff') {
      return <Navigate to="/go-to-smp-staff/dashboard" replace />;
    }
    if (user.role === 'admin') {
      return <Navigate to="/go-to-smp-admin/dashboard" replace />;
    }
    if (user.role === 'customer') {
      return <Navigate to="/customer/dashboard" replace />;
    }
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
