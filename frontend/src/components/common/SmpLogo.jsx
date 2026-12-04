import React from 'react';

const SmpLogo = ({
  height = 40,
  className = '',
  framed = true,
  alt = 'SMP Official Logo'
}) => {
  const diameter = Math.max(28, Number(height) || 40);
  const innerSize = framed ? Math.round(diameter * 0.88) : diameter;

  return (
    <span
      className={`smp-circular-logo d-inline-flex align-items-center justify-content-center shadow-sm flex-shrink-0 ${className}`}
      style={{
        width: `${diameter}px`,
        height: `${diameter}px`,
        borderRadius: '50%',
        overflow: 'hidden',
        background: 'radial-gradient(circle at center, #111827 0%, #070B14 100%)',
        border: framed ? '1.5px solid rgba(56, 189, 248, 0.45)' : '1px solid rgba(148, 163, 184, 0.25)',
        padding: `${Math.max(2, Math.round((diameter - innerSize) / 2))}px`,
      }}
    >
      <img
        src="/images/smp-logo.png"
        alt={alt}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          borderRadius: '50%',
          display: 'block'
        }}
      />
    </span>
  );
};

export default SmpLogo;
