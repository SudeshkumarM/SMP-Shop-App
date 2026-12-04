import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import SmpLogo from '../../components/common/SmpLogo';

const ForgotPassword = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [mode, setMode] = useState('email'); // 'email' (verification link) or 'otp' (mobile SMS OTP)
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  // Mobile OTP state
  const [step, setStep] = useState(1);
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleEmailResetLink = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      addToast('Please enter a valid registered email address', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password-email', { email: cleanEmail });
      if (res.data.success) {
        setEmailSent(true);
        setResendCooldown(45);
        addToast(res.data.message || 'Check your email for the password reset link.', 'success');
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Error processing password reset request', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!identifier) {
      addToast('Please enter your mobile number', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { identifier, channel: 'sms' });
      if (res.data.success) {
        addToast(res.data.message, 'success');
        setStep(2);
        setResendCooldown(45);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not request mobile recovery code', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetWithOtp = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast('Passwords do not match', 'error');
      return;
    }
    if (
      newPassword.length < 8 ||
      newPassword.length > 128 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      addToast('Use 8-128 characters with uppercase, lowercase, and numeric characters.', 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        identifier,
        channel: 'sms',
        otp,
        newPassword
      });

      if (res.data.success) {
        addToast(res.data.message, 'success');
        navigate('/customer/login');
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Password reset failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || loading) return;
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', {
        identifier,
        channel: 'sms'
      });
      if (res.data.success) {
        addToast('If the account exists, a new verification code was requested.', 'success');
        setOtp('');
        setResendCooldown(45);
      }
    } catch (err) {
      addToast(err.response?.data?.message || 'Could not request another verification code.', 'error');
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
              <h3 className="fw-bold brand-font mb-1 text-white">Password Recovery</h3>
              <p className="text-muted small">
                Reset your password securely via registered email link or mobile OTP.
              </p>
            </div>

            {/* Mode Selector Tabs */}
            <div className="d-flex justify-content-center mb-4">
              <div className="btn-group btn-group-sm rounded-pill p-1" style={{ backgroundColor: '#0F172A', border: '1px solid #334155' }}>
                <button
                  type="button"
                  className={`btn rounded-pill px-3 fw-semibold ${mode === 'email' ? 'btn-primary text-white' : 'btn-link text-muted text-decoration-none'}`}
                  onClick={() => setMode('email')}
                >
                  <i className="bi bi-envelope me-1"></i> Email Reset Link
                </button>
                <button
                  type="button"
                  className={`btn rounded-pill px-3 fw-semibold ${mode === 'otp' ? 'btn-primary text-white' : 'btn-link text-muted text-decoration-none'}`}
                  onClick={() => setMode('otp')}
                >
                  <i className="bi bi-phone me-1"></i> Mobile OTP
                </button>
              </div>
            </div>

            {mode === 'email' ? (
              emailSent ? (
                <div className="text-center py-2">
                  <div
                    className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                    style={{ width: '64px', height: '64px', backgroundColor: 'rgba(16, 185, 129, 0.18)', color: '#10B981' }}
                  >
                    <i className="bi bi-envelope-check-fill fs-2"></i>
                  </div>
                  <h5 className="fw-bold text-white mb-2">Check Your Email</h5>
                  <p className="small mb-3" style={{ color: '#CBD5E1' }}>
                    If an account with <strong className="text-info">{email.trim().toLowerCase()}</strong> exists, we have sent a secure single-use password reset link. The link expires in 15 minutes.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline-info btn-sm rounded-pill px-4 mb-3"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handleEmailResetLink}
                  >
                    {resendCooldown > 0 ? `Resend Link in ${resendCooldown}s` : 'Send Another Link'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEmailResetLink} autoComplete="off">
                  <div className="mb-4">
                    <label className="form-label small fw-semibold text-white">Registered Email Address</label>
                    <div className="input-group">
                      <span className="input-group-text"><i className="bi bi-envelope text-secondary"></i></span>
                      <input
                        type="email"
                        required
                        autoComplete="off"
                        placeholder="Enter your registered email address"
                        className="form-control"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={loading} className="btn btn-primary w-100 py-2 rounded-pill fw-bold mb-3 shadow-sm">
                    {loading ? <span className="spinner-border spinner-border-sm me-2" role="status"></span> : 'Send Password Reset Link'}
                  </button>
                </form>
              )
            ) : step === 1 ? (
              <form onSubmit={handleRequestOtp} autoComplete="off">
                <div className="mb-4">
                  <label className="form-label small fw-semibold text-white">Registered Mobile Number</label>
                  <div className="input-group">
                    <span className="input-group-text"><i className="bi bi-phone text-secondary"></i></span>
                    <input
                      type="tel"
                      required
                      autoComplete="off"
                      pattern="[6-9][0-9]{9}"
                      maxLength={10}
                      placeholder="Enter your registered mobile number"
                      className="form-control"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    />
                  </div>
                </div>
                <button type="submit" disabled={loading} className="btn btn-primary w-100 py-2 rounded-pill fw-bold mb-3 shadow-sm">
                  {loading ? <span className="spinner-border spinner-border-sm me-2"></span> : 'Send Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetWithOtp} autoComplete="off">
                <div className="alert alert-success py-2 small text-center">
                  If an account matches, a verification code was requested. The code is valid for 5 minutes.
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-white">6-Digit Verification Code</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    placeholder="Enter 6-digit code"
                    className="form-control text-center fs-4 fw-bold"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-white">New Password</label>
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    placeholder="8-128 chars, upper, lower & number"
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="mb-4">
                  <label className="form-label small fw-semibold text-white">Confirm New Password</label>
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    placeholder="Confirm new password"
                    className="form-control"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <button type="submit" disabled={loading} className="btn btn-success w-100 py-2 rounded-pill fw-bold mb-2">
                  {loading ? <span className="spinner-border spinner-border-sm me-2"></span> : 'Reset Password'}
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={handleResendCode}
                  className="btn btn-outline-info w-100 py-2 rounded-pill fw-semibold mb-2"
                >
                  {resendCooldown > 0 ? `Resend Code in ${resendCooldown}s` : 'Resend Code'}
                </button>
              </form>
            )}

            <div className="text-center small mt-3">
              <Link to="/customer/login" className="text-info text-decoration-none fw-semibold">
                <i className="bi bi-arrow-left me-1"></i> Back to Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
