export const STATION_PARAM_KEYS = Object.freeze([
  'direction',
  'line',
  'towards',
  'key1',
  'key2',
  'isexpress',
]);

const SAFE_VALUE_PATTERN = /^[A-Za-z0-9_-]{1,120}$/;

const normalizeValue = (value) => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const text = String(raw).trim();
  return SAFE_VALUE_PATTERN.test(text) ? text : '';
};

export const sanitizeStationParams = (input = {}) => {
  if (!input || typeof input !== 'object') return {};
  const clean = {};
  for (const key of STATION_PARAM_KEYS) {
    const value = normalizeValue(input[key]);
    if (value) clean[key] = value;
  }
  return clean;
};

export const buildStationLocation = (pagePath, params) => ({
  path: pagePath,
  query: sanitizeStationParams(params),
});

export const resolveStationParams = (query, fallbackParams) => ({
  ...fallbackParams,
  ...sanitizeStationParams(query),
});
