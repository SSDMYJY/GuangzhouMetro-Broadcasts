import { apiRequest } from './http';

export const fetchPublicCatalog = () => apiRequest('/api/public/catalog', { timeoutMs: 10000 });

export const fetchPublicDirectionStations = (directionId, keywords = null) => {
  const query = new URLSearchParams();
  if (Array.isArray(keywords)) {
    keywords.filter(Boolean).forEach((keyword, index) => query.set(`key${index + 1}`, keyword));
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return apiRequest(`/api/public/directions/${encodeURIComponent(directionId)}/stations${suffix}`, {
    timeoutMs: 15000,
  });
};
