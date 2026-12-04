import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import SmpLogo from '../../components/common/SmpLogo';

const getRegistrationFailure = (error) => {
  const status = error.response?.status;
  const code = error.response?.data?.code;
  if (code === 'CAPTCHA_VERIFICATION_FAILED') {
    return {
      captchaError: error.response?.data?.message || 'Verification number does not match. Please try again.'
    };
  }
  if (status === 429) {
    return { formError: error.response?.data?.message || 'Too many attempts. Please wait a few minutes before trying again.' };
  }
  if (status === 409) {
    const message = String(error.response?.data?.message || '').toLowerCase();
    if (message.includes('username')) {
      return { field: 'username', message: 'This username is already in use.' };
    }
    if (message.includes('email')) {
      return { field: 'email', message: 'An account with this email already exists.' };
    }
    if (message.includes('mobile') || message.includes('phone')) {
      return { field: 'phone', message: 'An account with this mobile number already exists.' };
    }
    return { formError: 'An account with these details already exists. Review your username, email, and mobile number.' };
  }
  if (status >= 500) {
    return { formError: 'Registration is temporarily unavailable. Please try again later.' };
  }

  const validationMessage = String(error.response?.data?.message || '').toLowerCase();
  if (validationMessage.includes('full name')) {
    return { field: 'fullName', message: 'Enter a name between 2 and 100 characters.' };
  }
  if (validationMessage.includes('username')) {
    return { field: 'username', message: 'Use 3–30 letters, numbers, or underscores.' };
  }
  if (validationMessage.includes('email')) {
    return { field: 'email', message: 'Enter a valid email address.' };
  }
  if (validationMessage.includes('mobile') || validationMessage.includes('phone')) {
    return { field: 'phone', message: 'Enter a valid 10-digit Indian mobile number.' };
  }
  if (validationMessage.includes('password')) {
    return { field: 'password', message: 'Use 8–128 characters with uppercase, lowercase, and a number.' };
  }
  if (status === 400) {
    return { formError: error.response?.data?.message || 'Please review your details and try again.' };
  }
  return { formError: 'Could not complete registration. Check your connection and try again.' };
};

const CustomerRegister = () => {
  const navigate = useNavigate();
  const { setSession, triggerAuthSplash } = useAuth();

  const [step, setStep] = useState(1); // 1 = Details, 2 = Registration Verification (6-digit CAPTCHA)
  const [loading, setLoading] = useState(false);
  const [refreshingChallenge, setRefreshingChallenge] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [captchaError, setCaptchaError] = useState('');

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');

  // 6-digit Visual Verification Challenge State
  const [challenge, setChallenge] = useState(null); // { challengeId, svgDataUri, expiresInSeconds }
  const [captchaCode, setCaptchaCode] = useState('');

  const setFieldError = (field, message) => {
    setFieldErrors((previous) => ({ ...previous, [field]: message }));
  };

  const clearFieldError = (field) => {
    setFormError('');
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const renderFieldError = (field) => fieldErrors[field] ? (
    <div id={`${field}-error`} className="registration-field-error" role="alert">
      {fieldErrors[field]}
    </div>
  ) : null;

  const validateForm = () => {
    const errors = {};
    const cleanName = fullName.trim();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2 || cleanName.length > 100) {
      errors.fullName = 'Enter a name between 2 and 100 characters.';
    }
    if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
      errors.username = 'Use 3–30 letters, numbers, or underscores.';
    }
    if (cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (
      password.length < 8 ||
      password.length > 128 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      errors.password = 'Use 8–128 characters with uppercase, lowercase, and a number.';
    }
    if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const requestNewChallenge = async (previousChallengeId = null) => {
    const res = await api.post('/auth/customer/registration-challenge', {
      previousChallengeId
    });
    if (!res.data?.success || !res.data?.challengeId || !res.data?.svgDataUri) {
      throw new Error(res.data?.message || 'Verification challenge could not be generated.');
    }
    setChallenge({
      challengeId: res.data.challengeId,
      svgDataUri: res.data.svgDataUri,
      expiresInSeconds: res.data.expiresInSeconds || 300
    });
    setCaptchaCode('');
    setCaptchaError('');
  };

  // Step 1 -> Step 2
  const handleContinueToVerification = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});
    if (!validateForm()) return;

    setLoading(true);
    try {
      await requestNewChallenge(challenge?.challengeId || null);
      setStep(2);
    } catch (err) {
      const failure = getRegistrationFailure(err);
      setFormError(failure.formError || 'Could not initialize registration verification. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshCode = async () => {
    if (refreshingChallenge || loading) return;
    setRefreshingChallenge(true);
    setCaptchaError('');
    try {
      await requestNewChallenge(challenge?.challengeId || null);
    } catch (err) {
      setCaptchaError(err.response?.data?.message || 'Could not generate a new verification code. Please try again.');
    } finally {
      setRefreshingChallenge(false);
    }
  };

  // Step 2 -> Complete Registration
  const handleCompleteRegistration = async (e) => {
    e.preventDefault();
    setFormError('');
    setCaptchaError('');

    if (!challenge?.challengeId) {
      setCaptchaError('Verification session expired. Click Refresh Code to get a new number.');
      return;
    }
    if (!/^\d{6}$/.test(captchaCode.trim())) {
      setCaptchaError('Enter the exact 6-digit verification number shown above.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/customer/register', {
        fullName,
        username,
        email,
        phone,
        password,
        address,
        city,
        state,
        pincode,
        challengeId: challenge.challengeId,
        captchaCode: captchaCode.trim()
      });

      if (res.data?.success && res.data?.token) {
        setSession({
          token: res.data.token,
          user: res.data.user,
          rememberMe: true,
          welcomeMessage: res.data.welcomeMessage || `Welcome ${res.data.user?.name}!`
        });
        await triggerAuthSplash('Account Created • Opening Dashboard');
        navigate('/customer/dashboard', { replace: true });
      }
    } catch (err) {
      const failure = getRegistrationFailure(err);
      if (failure.captchaError) {
        setCaptchaError(failure.captchaError);
      } else if (failure.field) {
        setStep(1);
        setFieldError(failure.field, failure.message);
      } else if (failure.formError) {
        setStep(1);
        setFormError(failure.formError);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5 fade-in">
      <div className="row justify-content-center">
        <div className={step === 2 ? 'col-lg-5 col-md-7' : 'col-lg-7 col-md-9'}>
          <div className="smp-card p-4 p-md-5" style={{ backgroundColor: '#1E293B', borderColor: '#334155' }}>
            <div className="text-center mb-4">
              <div className="mb-3">
                <SmpLogo height={40} />
              </div>
              {step === 1 ? (
                <>
                  <h3 className="fw-bold brand-font mb-1 text-white">Create Customer Account</h3>
                  <p className="text-muted small mb-0">
                    Join SMP for seamless shopping, orders &amp; exclusive dress collections
                  </p>
                </>
              ) : (
                <>
                  <h3 className="fw-bold brand-font mb-1 text-white">Registration Verification</h3>
                  <p className="text-muted small mb-0">
                    Step 2 of 2: Complete visual security verification
                  </p>
                </>
              )}
            </div>

            {formError && (
              <div className="registration-form-error mb-3" role="alert" aria-live="polite">
                {formError}
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleContinueToVerification} autoComplete="off" noValidate className="registration-form">
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-full-name">Full Name *</label>
                    <input
                      id="registration-full-name"
                      type="text"
                      required
                      autoComplete="off"
                      placeholder="Enter your full name"
                      className={`form-control${fieldErrors.fullName ? ' is-invalid' : ''}`}
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      aria-describedby={fieldErrors.fullName ? 'fullName-error' : undefined}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        clearFieldError('fullName');
                      }}
                    />
                    {renderFieldError('fullName')}
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-username">Username *</label>
                    <input
                      id="registration-username"
                      type="text"
                      required
                      autoComplete="off"
                      placeholder="Enter your username"
                      className={`form-control${fieldErrors.username ? ' is-invalid' : ''}`}
                      aria-invalid={Boolean(fieldErrors.username)}
                      aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                        clearFieldError('username');
                      }}
                    />
                    {renderFieldError('username')}
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-email">Email Address *</label>
                    <input
                      id="registration-email"
                      type="email"
                      required
                      autoComplete="off"
                      placeholder="Enter your email address"
                      className={`form-control${fieldErrors.email ? ' is-invalid' : ''}`}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearFieldError('email');
                      }}
                    />
                    {renderFieldError('email')}
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-phone">Mobile Number (10 Digits) *</label>
                    <div className="input-group">
                      <span className="input-group-text">+91</span>
                      <input
                        id="registration-phone"
                        type="tel"
                        required
                        autoComplete="off"
                        pattern="[6-9][0-9]{9}"
                        placeholder="Enter your mobile number"
                        className={`form-control${fieldErrors.phone ? ' is-invalid' : ''}`}
                        aria-invalid={Boolean(fieldErrors.phone)}
                        aria-describedby={fieldErrors.phone ? 'phone-error' : 'phone-help'}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                          clearFieldError('phone');
                        }}
                      />
                    </div>
                    {renderFieldError('phone')}
                    <div id="phone-help" className="form-text text-muted">Contact number for orders and delivery updates.</div>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-password">Password *</label>
                    <input
                      id="registration-password"
                      type="password"
                      required
                      autoComplete="new-password"
                      placeholder="Create your password"
                      minLength={8}
                      maxLength={128}
                      className={`form-control${fieldErrors.password ? ' is-invalid' : ''}`}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearFieldError('password');
                      }}
                    />
                    {renderFieldError('password')}
                  </div>

                  <div className="col-md-6">
                    <label className="form-label small fw-semibold text-white" htmlFor="registration-confirm-password">Confirm Password *</label>
                    <input
                      id="registration-confirm-password"
                      type="password"
                      required
                      autoComplete="new-password"
                      placeholder="Confirm your password"
                      minLength={8}
                      maxLength={128}
                      className={`form-control${fieldErrors.confirmPassword ? ' is-invalid' : ''}`}
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={fieldErrors.confirmPassword ? 'confirmPassword-error' : undefined}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearFieldError('confirmPassword');
                      }}
                    />
                    {renderFieldError('confirmPassword')}
                  </div>

                  <div className="col-12">
                    <label className="form-label small fw-semibold text-white">Delivery Address</label>
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Enter your delivery address"
                      className="form-control"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </div>

                  <div className="col-md-4 col-6">
                    <label className="form-label small fw-semibold text-white">City</label>
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Enter your city"
                      className="form-control"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>

                  <div className="col-md-4 col-6">
                    <label className="form-label small fw-semibold text-white">State</label>
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Enter your state"
                      className="form-control"
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                    />
                  </div>

                  <div className="col-md-4 col-12">
                    <label className="form-label small fw-semibold text-white">Pincode</label>
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Enter your pincode"
                      className="form-control"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    />
                  </div>

                  <div className="col-12 mt-4">
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn btn-primary w-100 py-2 rounded-pill fw-bold shadow"
                    >
                      {loading ? (
                        <>
                          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                          Preparing Verification...
                        </>
                      ) : (
                        <>
                          Register / Continue <i className="bi bi-arrow-right ms-1"></i>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCompleteRegistration} autoComplete="off">
                <div
                  className="p-4 rounded-4 text-center mb-3"
                  style={{ backgroundColor: '#0F172A', border: '1px solid #334155' }}
                >
                  <div className="small text-uppercase fw-bold mb-2" style={{ color: '#94A3B8', letterSpacing: '0.08em' }}>
                    Your Verification Number:
                  </div>
                  <div className="d-flex justify-content-center my-2">
                    {challenge?.svgDataUri && (
                      <img
                        src={challenge.svgDataUri}
                        alt="Six-digit visual verification number"
                        className="rounded-3 shadow-sm img-fluid"
                        style={{ maxWidth: '250px', height: 'auto' }}
                      />
                    )}
                  </div>
                  <p className="small mb-0 mt-2" style={{ color: '#CBD5E1' }}>
                    Enter the six-digit number shown above to complete your registration.
                  </p>
                </div>

                {captchaError && (
                  <div className="alert alert-danger py-2 small text-center" role="alert">
                    {captchaError}
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-white" htmlFor="registration-captcha-input">
                    Enter Verification Number
                  </label>
                  <input
                    id="registration-captcha-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    autoComplete="off"
                    placeholder="Enter 6-digit number"
                    className="form-control form-control-lg text-center fw-bold font-monospace"
                    style={{ letterSpacing: '8px' }}
                    value={captchaCode}
                    onChange={(e) => {
                      setCaptchaCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setCaptchaError('');
                    }}
                  />
                </div>

                <div className="d-grid gap-2">
                  <button
                    type="submit"
                    disabled={loading || captchaCode.length !== 6}
                    className="btn btn-success py-2 rounded-pill fw-bold shadow"
                  >
                    {loading ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                        Verifying &amp; Completing Registration...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check2-circle me-1"></i> Complete Registration
                      </>
                    )}
                  </button>

                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      onClick={handleRefreshCode}
                      disabled={refreshingChallenge || loading}
                      className="btn btn-outline-info btn-sm flex-grow-1 rounded-pill fw-semibold"
                    >
                      <i className={`bi ${refreshingChallenge ? 'bi-arrow-repeat' : 'bi-arrow-clockwise'} me-1`}></i>
                      {refreshingChallenge ? 'Refreshing...' : 'Refresh Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setCaptchaError('');
                      }}
                      disabled={loading}
                      className="btn btn-outline-secondary btn-sm rounded-pill px-3"
                    >
                      <i className="bi bi-arrow-left me-1"></i> Edit Details
                    </button>
                  </div>
                </div>
              </form>
            )}

            <hr className="my-4" style={{ borderColor: '#334155' }} />

            <div className="text-center small text-muted">
              Already have an account?{' '}
              <Link to="/customer/login" className="text-info fw-bold text-decoration-none">
                Login here
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerRegister;
