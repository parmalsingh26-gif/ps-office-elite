export function getStoredUser() {
  try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
}

export function getAuthToken() {
  const u = getStoredUser();
  return u?.authToken || u?.adminToken || u?.token || '';
}

export function authHeaders(extra = {}) {
  const t = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(t ? { Authorization: `Bearer ${t}` } : {}),
    ...extra,
  };
}

