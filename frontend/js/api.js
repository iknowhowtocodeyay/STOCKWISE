import { API_ROOT, CONFIG } from './config.js';

/**
 * Small error type that keeps HTTP details available to the UI.
 */
export class ApiError extends Error {
  constructor(message, status = 0, data = null, options = {}) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

/**
 * Firebase integration hook.
 *
 * Authentication is intentionally not implemented yet. A future auth module can
 * attach a token without changing any service or page:
 *
 *   import { setAuthTokenProvider } from './api.js';
 *   setAuthTokenProvider(() => firebase.auth().currentUser?.getIdToken() ?? null);
 */
let authTokenProvider = async () => null;

export function setAuthTokenProvider(provider) {
  authTokenProvider = typeof provider === 'function' ? provider : async () => null;
}

async function resolveAuthToken() {
  try {
    const token = await authTokenProvider();
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch (error) {
    // A broken token provider should not take down the whole request layer.
    console.warn('[StockWise] Could not resolve an auth token.', error);
    return null;
  }
}

function buildUrl(endpoint) {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${API_ROOT}${path}`;
}

async function readResponseBody(response) {
  if (response.status === 204) return null;

  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function errorMessageForStatus(status) {
  const messages = {
    400: 'The request could not be processed. Please check the information and try again.',
    401: 'Your session has expired. Please sign in again.',
    403: 'You do not have permission to perform this action.',
    404: 'The requested item could not be found.',
    409: 'That change conflicts with existing data.',
    422: 'Please check the submitted information and try again.',
    429: 'Too many requests. Please wait a moment and try again.',
    500: 'The server ran into a problem. Please try again.',
    502: 'The server is temporarily unavailable. Please try again.',
    503: 'The server is temporarily unavailable. Please try again.',
  };

  return messages[status] || `The request failed (HTTP ${status}).`;
}

/**
 * Perform a request and normalize errors so pages only need to handle ApiError.
 */
async function request(method, endpoint, data) {
  const url = buildUrl(endpoint);
  const headers = { Accept: 'application/json' };
  const hasBody = data !== undefined && method !== 'GET';

  if (hasBody) headers['Content-Type'] = 'application/json';

  const token = await resolveAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: hasBody ? JSON.stringify(data) : undefined,
      signal: controller.signal,
    });

    const payload = await readResponseBody(response);

    if (!response.ok) {
      const serverMessage =
        payload && typeof payload === 'object'
          ? payload.message || payload.error || payload.detail
          : null;

      throw new ApiError(serverMessage || errorMessageForStatus(response.status), response.status, payload);
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    if (error.name === 'AbortError') {
      throw new ApiError('The request timed out. Please try again.', 0, null, { cause: error });
    }

    throw new ApiError(
      'Unable to reach the StockWise API. Check your connection and try again.',
      0,
      null,
      { cause: error },
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Minimal Fetch wrapper used by every data service.
 * Services own endpoint paths; pages never call fetch directly.
 */
export const api = Object.freeze({
  get: (endpoint) => request('GET', endpoint),
  post: (endpoint, data = {}) => request('POST', endpoint, data),
  put: (endpoint, data = {}) => request('PUT', endpoint, data),
  delete: (endpoint) => request('DELETE', endpoint),
});
