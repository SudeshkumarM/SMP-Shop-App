import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';
import { useToast } from './ToastContext';
import { getActiveToken, pinTabSession, saveAuthSession, clearAuthSession } from '../utils/authStorage';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getActiveToken());
  const [loading, setLoading] = useState(true);
  const [splash, setSplash] = useState({ visible: false, label: '' });
  const splashTimerRef = useRef(null);
  const verifiedTokenRef = useRef(null);
  const { addToast } = useToast();

  useEffect(() => () => {
    if (splashTimerRef.current) clearTimeout(splashTimerRef.current);
  }, []);

  const triggerAuthSplash = (label = '') =>
    new Promise((resolve) => {
      if (splashTimerRef.current) clearTimeout(splashTimerRef.current);
      setSplash({ visible: true, label });
      splashTimerRef.current = setTimeout(() => {
        setSplash({ visible: false, label: '' });
        resolve();
      }, 2000);
    });

  const setSession = ({ token: nextToken, user: nextUser, rememberMe = false, welcomeMessage = '' }) => {
    saveAuthSession({ token: nextToken, user: nextUser, rememberMe });
    verifiedTokenRef.current = nextToken;
    setToken(nextToken);
    setUser(nextUser);
    if (welcomeMessage) {
      addToast(welcomeMessage, 'success');
    }
  };

  const loadUser = async (pathname = window.location.pathname, force = false) => {
    const savedToken = getActiveToken(pathname);
    if (!savedToken) {
      verifiedTokenRef.current = null;
      setToken(null);
      setUser(null);
      setLoading(false);
      return;
    }

    if (!force && verifiedTokenRef.current === savedToken) {
      setLoading(false);
      return;
    }

    setToken(savedToken);
    try {
      const res = await api.get('/auth/me');
      if (res.data.success) {
        const verifiedUser = res.data.user;
        verifiedTokenRef.current = savedToken;
        pinTabSession(savedToken, verifiedUser.role);
        setUser(verifiedUser);
      }
    } catch (err) {
      console.error('Failed to load user:', err.message);
      verifiedTokenRef.current = null;
      clearAuthSession();
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser(location.pathname);
  }, [location.pathname]);

  const login = async (role, identifier, password, rememberMe = false) => {
    let endpoint = '/auth/customer/login';
    let payload = { identifier, username: identifier, email: identifier, password };

    if (role === 'staff') {
      endpoint = '/auth/staff/login';
      payload = { staffIdOrEmail: identifier, identifier, username: identifier, email: identifier, password };
    } else if (role === 'admin') {
      endpoint = '/auth/admin/login';
      payload = { adminIdOrEmail: identifier, identifier, username: identifier, email: identifier, password };
    } else if (role === 'owner') {
      endpoint = '/auth/owner/login';
      payload = { email: identifier, username: identifier, identifier, password };
    }

    try {
      const res = await api.post(endpoint, payload);
      if (res.data.success) {
        const { token, user, welcomeMessage } = res.data;
        setSession({
          token,
          user,
          rememberMe,
          welcomeMessage: welcomeMessage || `Welcome ${user.name}!`
        });
        return { success: true, user, role: user.role };
      }
      const message = res.data.message || 'Login could not be completed.';
      addToast(message, 'error');
      return { success: false, message };
    } catch (error) {
      const msg = error.response?.data?.message || 'Login could not be completed. Please try again.';
      addToast(msg, 'error');
      return { success: false, message: msg };
    }
  };

  const logout = () => {
    const currentRole = user?.role || sessionStorage.getItem('smp_role') || 'customer';
    verifiedTokenRef.current = null;
    clearAuthSession(currentRole);
    setToken(null);
    setUser(null);
    addToast('You have been logged out.', 'info');

    // Return destination
    if (currentRole === 'staff') return '/go-to-smp-staff/login';
    if (currentRole === 'admin') return '/go-to-smp-admin/login';
    if (currentRole === 'owner') return '/go-to-smp-owner/login';
    return '/customer/login';
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role: user?.role || null,
        isAuthenticated: !!user,
        loading,
        splash,
        triggerAuthSplash,
        setSession,
        login,
        logout,
        loadUser,
        setUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
