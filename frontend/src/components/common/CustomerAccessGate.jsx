import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import SmpLogo from './SmpLogo';

const CustomerAccessGate = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    let active = true;
    api.get('/settings/customer-system/availability')
      .then((res) => {
        if (active) setSettings(res.data.settings || res.data.customerSystem);
      })
      .catch(() => {
        if (active) setSettings(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) {
    return (
      <div className="container py-5 text-center text-white">
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        Checking customer system availability...
      </div>
    );
  }

  const unavailable = settings &&
    !['owner', 'admin', 'staff'].includes(user?.role) &&
    (settings.customerSystemEnabled === false || settings.maintenanceMode === true);

  if (!unavailable) return children;

  const title = settings.maintenanceTitle && settings.maintenanceTitle !== 'Temporarily Unavailable'
    ? settings.maintenanceTitle
    : 'Temporarily Services Unavailable';
  const reason = settings.maintenanceReason ||
    'Scheduled system maintenance is currently underway.';

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center py-5 px-3 fade-in"
      style={{
        background: 'radial-gradient(circle at top, #1E1B4B 0%, #0B0E17 55%, #1A0A0E 100%)',
      }}
    >
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-7 col-md-9">
            <div
              className="smp-card p-4 p-md-5 text-center shadow-lg"
              style={{
                backgroundColor: '#111827',
                border: '1px solid rgba(220, 38, 38, 0.35)',
                borderRadius: '1.25rem',
              }}
            >
              <div className="mb-4">
                <SmpLogo height={52} />
              </div>

              <div
                className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
                style={{ width: '68px', height: '68px', backgroundColor: 'rgba(185, 28, 28, 0.2)', color: '#FCA5A5', border: '1px solid rgba(248, 113, 113, 0.35)' }}
              >
                <i className="bi bi-tools fs-2"></i>
              </div>

              <h2 className="fw-bold text-white mb-2">{title}</h2>
              <p className="lead mb-4" style={{ color: '#CBD5E1' }}>
                Our services are temporarily unavailable for a few days.
              </p>

              <div
                className="p-3 rounded-3 mb-4 text-start"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', border: '1px solid #334155' }}
              >
                <div className="small text-uppercase fw-bold mb-1" style={{ color: '#FCA5A5', letterSpacing: '0.05em' }}>
                  Maintenance Notice
                </div>
                <p className="mb-0 text-white fw-semibold">
                  Reason: <span style={{ color: '#E2E8F0', fontWeight: 400 }}>{reason}</span>
                </p>
              </div>

              <p className="mb-4" style={{ color: '#94A3B8' }}>
                Please try again later. Thank you for your patience and understanding.
              </p>

              <div className="d-flex justify-content-center gap-2 flex-wrap">
                <Link to="/" className="btn btn-outline-light rounded-pill px-4">
                  <i className="bi bi-house me-2"></i>Back to Home
                </Link>
                <Link to="/contact" className="btn btn-danger rounded-pill px-4">
                  <i className="bi bi-headset me-2"></i>Contact Support
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerAccessGate;
