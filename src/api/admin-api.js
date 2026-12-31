import { apiRequest } from './http';

const TOKEN_STORAGE_KEY = 'gzmtr_admin_session';

const memoryStorage = new Map();
const getStorage = (kind) => {
  if (typeof window === 'undefined') {
    return {
      getItem: (key) => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
      setItem: (key, value) => memoryStorage.set(key, value),
      removeItem: (key) => memoryStorage.delete(key),
    };
  }
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
  }
};

export const getAdminToken = () => {
  for (const kind of ['session', 'local']) {
    const storage = getStorage(kind);
    const raw = storage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.token && Number(parsed.expiresAt) > Date.now()) return parsed.token;
    } catch {
      // 忽略损坏缓存并清理
    }
    storage.removeItem(TOKEN_STORAGE_KEY);
  }
  return '';
};

export const setAdminToken = (token, expiresAt, remember = false) => {
  const target = getStorage(remember ? 'local' : 'session');
  const other = getStorage(remember ? 'session' : 'local');
  other.removeItem(TOKEN_STORAGE_KEY);
  target.setItem(TOKEN_STORAGE_KEY, JSON.stringify({ token, expiresAt }));
};

export const clearAdminToken = () => {
  getStorage('session').removeItem(TOKEN_STORAGE_KEY);
  getStorage('local').removeItem(TOKEN_STORAGE_KEY);
};

const unauthorizedListeners = new Set();
export const onAdminUnauthorized = (listener) => {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
};

const adminRequest = async (path, options = {}) => {
  const token = getAdminToken();
  try {
    return await apiRequest(path, { ...options, token });
  } catch (error) {
    if (error?.status === 401 && path !== '/api/admin/login') {
      clearAdminToken();
      for (const listener of unauthorizedListeners) listener(error);
    }
    throw error;
  }
};

export const adminLogin = async (password, remember = false) => {
  const data = await apiRequest('/api/admin/login', {
    method: 'POST',
    body: { password },
  });
  setAdminToken(data.token, data.expiresAt, remember);
  return data;
};

export const adminLogout = async () => {
  try {
    await adminRequest('/api/admin/logout', { method: 'POST' });
  } catch {
    // 即使服务端会话已失效也要清理本地 Token
  }
  clearAdminToken();
};

export const adminApi = {
  getCatalog: () => adminRequest('/api/admin/catalog'),
  getNotice: () => adminRequest('/api/admin/notice'),
  updateNotice: (payload) => adminRequest('/api/admin/notice', { method: 'PUT', body: payload }),
  createLine: (payload) => adminRequest('/api/admin/lines', { method: 'POST', body: payload }),
  updateLine: (id, payload) =>
    adminRequest(`/api/admin/lines/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  deleteLine: (id) =>
    adminRequest(`/api/admin/lines/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  reorderLines: (ids) => adminRequest('/api/admin/lines/order', { method: 'PUT', body: { ids } }),
  createDirection: (payload) =>
    adminRequest('/api/admin/directions', { method: 'POST', body: payload }),
  updateDirection: (id, payload) =>
    adminRequest(`/api/admin/directions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteDirection: (id) =>
    adminRequest(`/api/admin/directions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getSites: (params = {}) => {
    const query = new URLSearchParams();
    if (params.keyword) query.set('keyword', params.keyword);
    if (params.lineId) query.set('lineId', params.lineId);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return adminRequest(`/api/admin/sites${suffix}`);
  },
  createSite: (payload) => adminRequest('/api/admin/sites', { method: 'POST', body: payload }),
  getSite: (id) => adminRequest(`/api/admin/sites/${encodeURIComponent(id)}`),
  updateSite: (id, payload) =>
    adminRequest(`/api/admin/sites/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  deleteSite: (id) =>
    adminRequest(`/api/admin/sites/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  mergeSite: (id, targetSiteId) =>
    adminRequest(`/api/admin/sites/${encodeURIComponent(id)}/merge`, {
      method: 'POST',
      body: { targetSiteId },
    }),
  syncSites: () => adminRequest('/api/admin/sites/sync', { method: 'POST' }),
  getLineStationNumbers: (lineId) =>
    adminRequest(`/api/admin/lines/${encodeURIComponent(lineId)}/station-numbers`),
  saveLineStationNumbers: (lineId, items) =>
    adminRequest(`/api/admin/lines/${encodeURIComponent(lineId)}/station-numbers`, {
      method: 'PUT',
      body: { items },
    }),
  updateStationItemSite: (itemId, siteId) =>
    adminRequest(`/api/admin/station-items/${encodeURIComponent(itemId)}/site`, {
      method: 'PUT',
      body: { siteId },
    }),
  getStations: (directionId) =>
    adminRequest(`/api/admin/directions/${encodeURIComponent(directionId)}/stations`),
  saveStationsBatch: (directionId, items) =>
    adminRequest(`/api/admin/directions/${encodeURIComponent(directionId)}/stations/batch`, {
      method: 'PUT',
      body: { items },
    }),
  copyStations: (directionId, sourceDirectionId, mode = 'replace') =>
    adminRequest(`/api/admin/directions/${encodeURIComponent(directionId)}/copy-from`, {
      method: 'POST',
      body: { sourceDirectionId, mode },
    }),
  importJsonUrl: (url) =>
    adminRequest('/api/admin/import-json-url', { method: 'POST', body: { url } }),
  exportBackup: () => adminRequest('/api/admin/export'),
  importBackup: (payload) => adminRequest('/api/admin/import', { method: 'POST', body: payload }),
};
