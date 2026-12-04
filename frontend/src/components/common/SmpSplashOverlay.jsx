import React from 'react';

const SmpSplashOverlay = ({ visible, label = '' }) => {
  if (!visible) return null;

  return (
    <div
      className="smp-auth-splash-overlay"
      role="status"
      aria-live="polite"
      aria-label="Signing you in"
    >
      <div className="smp-auth-splash-card text-center">
        <div className="smp-auth-splash-logo-wrap mx-auto mb-3">
          <img
            src="/images/smp-logo.png"
            alt="SMP Official Logo"
            className="smp-auth-splash-logo"
          />
        </div>
        {label && (
          <div className="fw-semibold small text-uppercase" style={{ color: '#93C5FD', letterSpacing: '0.12em' }}>
            {label}
          </div>
        )}
      </div>
    </div>
  );
};

export default SmpSplashOverlay;
