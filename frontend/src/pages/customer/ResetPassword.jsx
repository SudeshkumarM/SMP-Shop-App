import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import SmpLogo from '../../components/common/SmpLogo';

const ResetPassword = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [checkingToken, setCheckingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    const verifyToken = async () => {
      try {
        const res = await api.get(`/auth/reset-password/${token}/verify`);
        if (active) {
          setTokenValid(Boolean(res.data?.valid));
        }
      } catch (err) {
        if (active) {
          setTokenValid(false);
          setTokenError(
            err.response?.data?.message || 'This password reset link is invalid or has expired.'
          );
        }
      } finally {
        if (active) setCheckingToken(false);
      }
    };
    verifyToken();
    return () => { active = false; };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!newPassword || !confirmPassword) {
      addToast('Please enter and confirm your new password', 'warning');
      return;
    }

    if (
      newPassword.length < 8 ||
      newPassword.length > 128 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      addToast('Use 8–128 characters with uppercase, lowercase, and numeric characters.', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      addToast('Passwords do not match. Please verify.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post(`/auth/reset-password/${token}`, { newPassword });
      if (res.data.success) {
        setSuccess(true);
        addToast(res.data.message || 'Password reset successful! You can now log in.', 'success');
        setTimeout(() => {
          navigate('/customer/login');
        }, 2000);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Password reset failed. The link may have expired.';
      addToast(msg, 'error');
      if (err.response?.status === 400) {
        setTokenError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5 fade-in">
      <div className="row justify-content-center">
        <div className="col-lg-5 col-md-7">
          <div className="smp-card p-4 p-md-5 shadow-lg" style={{ backgroundColor: '#1E293B', borderColor: '#334155' }}>
            <div className="text-center mb-4">
              <div className="mb-3">
                <SmpLogo height={38} />
              </div>
              <h3 className="fw-bold brand-font mb-1 text-white">Reset Password</h3>
              <p className="text-muted small">Choose a strong new password for your SMP account.</p>
            </div>

            {checkingToken ? (
              <div className="text-center py-4 text-white">
                <span className="spinner-border spinner-border-sm me-2 text-info" role="status"></span>
                Verifying reset link...
              </div>
            ) : !tokenValid ? (
              <div className="text-center py-3">
                <div className="alert alert-danger small" role="alert">
                  <i className="bi bi-exclamation-triangle-fill me-2"></i>
                  {tokenError || 'Invalid or expired password reset link.'}
                </div>
                <Link to="/forgot-password" className="btn btn-primary rounded-pill px-4 fw-semibold mt-2">
                  Request New Reset Link
                </Link>
              </div>
            ) : success ? (
              <div className="alert alert-success text-center py-4 rounded-3">
                <i className="bi bi-check-circle-fill display-5 text-success mb-2 d-block"></i>
                <h5 className="fw-bold text-dark mb-1">Password Reset Complete!</h5>
                <p className="small text-muted mb-3">
                  Your credentials have been updated securely. Redirecting you to login...
                </p>
                <Link to="/customer/login" className="btn btn-primary btn-sm rounded-pill px-4 fw-semibold">
                  Go to Sign In
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} autoComplete="off">
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-white">New Password <span className="text-danger">*</span></label>
                  <div className="input-group">
                    <span className="input-group-text"><i className="bi bi-lock text-secondary"></i></span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="8+ chars, uppercase, lowercase & number"
                      className="form-control"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="form-label small fw-semibold text-white">Confirm New Password <span className="text-danger">*</span></label>
                  <div className="input-group">
                    <span className="input-group-text"><i className="bi bi-check-circle text-secondary"></i></span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      className="form-control"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn btn-primary w-100 py-2 rounded-pill fw-bold mb-3 shadow-sm"
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                      Updating Password...
                    </>
                  ) : (
                    'Reset & Save Password'
                  )}
                </button>
              </form>
            )}

            <div className="text-center small mt-2">
              <Link to="/customer/login" className="text-info text-decoration-none fw-semibold">
                <i className="bi bi-arrow-left me-1"></i> Back to Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
