import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

const PwaContext = createContext();

const ROLE_MANIFEST_CONFIG = {
  customer: {
    href: '/manifest.webmanifest',
    label: 'Install SMP Shop App',
    title: 'SMP | Premium E-Commerce & Retail System'
  },
  staff: {
    href: '/manifest-staff.webmanifest',
    label: 'Install Staff POS App',
    title: 'SMP Staff POS Terminal'
  },
  admin: {
    href: '/manifest-admin.webmanifest',
    label: 'Install Admin App',
    title: 'SMP Admin Console'
  },
  owner: {
    href: '/manifest-owner.webmanifest',
    label: 'Install Owner App',
    title: 'SMP Owner Executive Suite'
  }
};

export const PwaProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [deferredPrompt, setDeferredPrompt] = useState(() => (
    typeof window !== 'undefined' ? window.__smpDeferredInstallPrompt || null : null
  ));
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  const activeRole = isAuthenticated && user?.role && ROLE_MANIFEST_CONFIG[user.role]
    ? user.role
    : 'customer';
  const manifestConfig = ROLE_MANIFEST_CONFIG[activeRole];

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIosDevice = /iphone|ipad|ipod/i.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroidDevice = /android/i.test(ua);
  const isSafariBrowser = Boolean(ua) &&
    /safari/i.test(ua) &&
    !/chrome|crios|fxios|android|edg|opr/i.test(ua);
  const isChromiumOrSupported = Boolean(
    typeof window !== 'undefined' &&
    ('serviceWorker' in navigator || 'BeforeInstallPromptEvent' in window || isIosDevice || isSafariBrowser)
  );

  useEffect(() => {
    const checkStandalone = () => {
      const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator.standalone === true;
      setIsInstalled(Boolean(standalone));
    };

    checkStandalone();

    const displayModeQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleDisplayChange = () => checkStandalone();
    if (displayModeQuery?.addEventListener) {
      displayModeQuery.addEventListener('change', handleDisplayChange);
    }

    if (window.__smpDeferredInstallPrompt) {
      setDeferredPrompt(window.__smpDeferredInstallPrompt);
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      window.__smpDeferredInstallPrompt = event;
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      window.__smpDeferredInstallPrompt = null;
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (displayModeQuery?.removeEventListener) {
        displayModeQuery.removeEventListener('change', handleDisplayChange);
      }
    };
  }, []);

  useEffect(() => {
    const manifestLink = document.getElementById('smp-pwa-manifest') ||
      document.querySelector('link[rel="manifest"]');
    if (manifestLink && manifestLink.getAttribute('href') !== manifestConfig.href) {
      manifestLink.setAttribute('href', manifestConfig.href);
    }
    document.title = manifestConfig.title;
  }, [manifestConfig.href, manifestConfig.title]);

  const canInstall = !isInstalled && (Boolean(deferredPrompt) || isIosDevice || isSafariBrowser || isChromiumOrSupported);

  const triggerInstall = async () => {
    if (isInstalled) return;
    const promptEvent = deferredPrompt || (typeof window !== 'undefined' ? window.__smpDeferredInstallPrompt : null);
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice.catch(() => null);
        if (choice?.outcome === 'accepted') {
          setIsInstalled(true);
        }
      } finally {
        window.__smpDeferredInstallPrompt = null;
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <PwaContext.Provider
      value={{
        activeRole,
        installLabel: manifestConfig.label,
        canInstall,
        isInstalled,
        isSafariBrowser,
        isIosDevice,
        hasNativePrompt: Boolean(deferredPrompt),
        triggerInstall
      }}
    >
      {children}

      {showGuideModal && (
        <div className="modal show d-block bg-dark bg-opacity-75 fade-in" tabIndex="-1" style={{ zIndex: 1080 }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border border-secondary shadow-lg" style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}>
              <div className="modal-header border-secondary">
                <h5 className="modal-title fw-bold text-white">
                  <i className="bi bi-phone me-2 text-info"></i>{manifestConfig.label}
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowGuideModal(false)}></button>
              </div>
              <div className="modal-body">
                {isIosDevice || isSafariBrowser ? (
                  <>
                    <p className="small text-light mb-3">
                      On iPhone, iPad, or Safari, install this web app directly from your browser:
                    </p>
                    <ol className="small text-light ps-3 mb-0 lh-lg">
                      <li>Tap the <strong>Share</strong> button (<i className="bi bi-box-arrow-up"></i>) in Safari&apos;s toolbar (or <strong>File → Add to Dock</strong> on macOS).</li>
                      <li>Select <strong>Add to Home Screen</strong>.</li>
                      <li>Confirm <strong>{manifestConfig.label.replace('Install ', '')}</strong> and tap <strong>Add</strong>.</li>
                    </ol>
                  </>
                ) : isAndroidDevice ? (
                  <>
                    <p className="small text-light mb-3">
                      To install on Android Chrome / Edge / Samsung Internet:
                    </p>
                    <ol className="small text-light ps-3 mb-0 lh-lg">
                      <li>Tap the browser menu button (<strong>⋮</strong>) at the top-right corner.</li>
                      <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                      <li>Confirm <strong>Install</strong> to add <strong>{manifestConfig.label.replace('Install ', '')}</strong> to your device.</li>
                    </ol>
                  </>
                ) : (
                  <>
                    <p className="small text-light mb-3">
                      To install on Desktop Chrome, Edge, or Brave:
                    </p>
                    <ol className="small text-light ps-3 mb-0 lh-lg">
                      <li>Click the <strong>Install app icon</strong> in the browser address bar, or open the browser menu (<strong>⋮</strong>).</li>
                      <li>Choose <strong>Install {manifestConfig.label.replace('Install ', '')}</strong> (or <strong>Cast, save, and share → Install page as app</strong>).</li>
                      <li>Once installed, the Install button will automatically disappear in the installed app window.</li>
                    </ol>
                  </>
                )}
              </div>
              <div className="modal-footer border-secondary">
                <button type="button" className="btn btn-primary btn-sm rounded-pill px-4" onClick={() => setShowGuideModal(false)}>
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
};

export const usePwa = () => useContext(PwaContext);
