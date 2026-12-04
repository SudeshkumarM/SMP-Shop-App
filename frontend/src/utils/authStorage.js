const PORTAL_TOKEN_KEYS = {
  owner: 'smp_token_owner',
  admin: 'smp_token_admin',
  staff: 'smp_token_staff',
  customer: 'smp_token_customer'
};

const PORTAL_ROLE_KEYS = {
  owner: 'smp_role_owner',
  admin: 'smp_role_admin',
  staff: 'smp_role_staff',
  customer: 'smp_role_customer'
};

export const getPortalForPath = (pathname = '') => {
  const path = String(pathname || (typeof window !== 'undefined' ? window.location.pathname : ''));
  if (path.startsWith('/go-to-smp-owner') || path.startsWith('/owner')) return 'owner';
  if (path.startsWith('/go-to-smp-admin') || path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/go-to-smp-staff') || path.startsWith('/staff')) return 'staff';
  return 'customer';
};

const getRememberedTokenCandidates = (portal) => {
  if (portal === 'owner') return ['owner'];
  if (portal === 'admin') return ['admin', 'owner'];
  if (portal === 'staff') return ['staff', 'admin', 'owner'];
  return ['customer'];
};

const safeGet = (storage, key) => {
  try {
    return storage?.getItem(key) || null;
  } catch {
    return null;
  }
};

const safeSet = (storage, key, value) => {
  try {
    storage?.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
};

const safeRemove = (storage, key) => {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
};

const getStorage = (kind) => {
  if (typeof window === 'undefined') return null;
  try {
    return window[kind] || null;
  } catch {
    return null;
  }
};

/**
 * Resolves the JWT token for the current tab + active portal context.
 * Prioritizes per-tab sessionStorage so another tab logging into a different
 * portal (e.g. Customer in Tab 2) can never overwrite Staff/Admin/Owner in Tab 1.
 */
export const getActiveToken = (pathname) => {
  const portal = getPortalForPath(pathname);
  const sessionStore = getStorage('sessionStorage');
  const localStore = getStorage('localStorage');
  const tabToken = safeGet(sessionStore, 'smp_token');
  const tabRole = safeGet(sessionStore, 'smp_role');

  if (tabToken) {
    // Allow Storefront/Customer routes to keep the active tab session (including owner/admin/staff),
    // while strictly preventing lower-privilege tokens from being sent inside Staff/Admin/Owner portals.
    if (
      portal === 'customer' ||
      tabRole === 'owner' ||
      tabRole === portal ||
      (portal === 'staff' && tabRole === 'admin')
    ) {
      return tabToken;
    }
  }

  for (const roleKey of getRememberedTokenCandidates(portal)) {
    const remembered = safeGet(localStore, PORTAL_TOKEN_KEYS[roleKey]);
    if (remembered) return remembered;
  }

  // Legacy single-key fallback only when its stored role is authorized for the portal
  const legacyToken = safeGet(localStore, 'smp_token');
  const legacyRole = safeGet(localStore, 'smp_role');
  if (
    legacyToken &&
    (
      (portal === 'customer' && (!legacyRole || legacyRole === 'customer')) ||
      legacyRole === 'owner' ||
      legacyRole === portal ||
      (portal === 'staff' && legacyRole === 'admin')
    )
  ) {
    return legacyToken;
  }

  return null;
};

export const pinTabSession = (token, role) => {
  if (!token || !role) return;
  const sessionStore = getStorage('sessionStorage');
  safeSet(sessionStore, 'smp_token', token);
  safeSet(sessionStore, 'smp_role', role);
};

export const saveAuthSession = ({ token, user, rememberMe = false }) => {
  if (!token || !user?.role) return;
  const role = user.role;
  const localStore = getStorage('localStorage');

  pinTabSession(token, role);

  if (rememberMe && PORTAL_TOKEN_KEYS[role]) {
    safeSet(localStore, PORTAL_TOKEN_KEYS[role], token);
    safeSet(localStore, PORTAL_ROLE_KEYS[role], role);
  } else if (PORTAL_TOKEN_KEYS[role]) {
    safeRemove(localStore, PORTAL_TOKEN_KEYS[role]);
    safeRemove(localStore, PORTAL_ROLE_KEYS[role]);
  }
};

export const clearAuthSession = (role) => {
  const sessionStore = getStorage('sessionStorage');
  const localStore = getStorage('localStorage');
  const activeRole = role || safeGet(sessionStore, 'smp_role') || getPortalForPath();
  safeRemove(sessionStore, 'smp_token');
  safeRemove(sessionStore, 'smp_role');

  if (activeRole && PORTAL_TOKEN_KEYS[activeRole]) {
    safeRemove(localStore, PORTAL_TOKEN_KEYS[activeRole]);
    safeRemove(localStore, PORTAL_ROLE_KEYS[activeRole]);
  }

  // Also clear legacy global keys if they belonged to this role
  const legacyRole = safeGet(localStore, 'smp_role');
  if (!legacyRole || legacyRole === activeRole) {
    safeRemove(localStore, 'smp_token');
    safeRemove(localStore, 'smp_role');
  }
};
