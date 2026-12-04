import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import CustomerLayout from './CustomerLayout';
import { useAuth } from '../context/AuthContext';

const CUSTOMER_SIDEBAR_PREFIXES = [
  '/products',
  '/product/',
  '/cart',
  '/customer/checkout',
  '/customer/payment'
];

const PublicLayout = () => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  const shouldUseCustomerSidebar =
    isAuthenticated &&
    user?.role === 'customer' &&
    CUSTOMER_SIDEBAR_PREFIXES.some((prefix) => location.pathname.startsWith(prefix));

  if (shouldUseCustomerSidebar) {
    return (
      <CustomerLayout fluid>
        <Outlet />
      </CustomerLayout>
    );
  }

  return (
    <div className="d-flex flex-column min-vh-100" style={{ backgroundColor: 'var(--smp-bg-primary)' }}>
      <Navbar />
      <main className="flex-grow-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default PublicLayout;
