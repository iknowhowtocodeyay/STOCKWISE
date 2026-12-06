/**
 * Central frontend configuration.
 *
 * DEVELOPMENT_MODE is the single switch between the local demo data and the
 * future PHP REST API:
 *   true  -> services read/write mock data in localStorage
 *   false -> services send requests to the API below
 */
export const CONFIG = Object.freeze({
  API_BASE_URL: 'http://localhost:8000',
  API_VERSION: 'v1',
  DEVELOPMENT_MODE: true,
  REQUEST_TIMEOUT_MS: 15000,
});

/** Full API root, e.g. http://localhost:8000/api/v1 */
export const API_ROOT = `${CONFIG.API_BASE_URL.replace(/\/+$/, '')}/api/${CONFIG.API_VERSION}`;

/** Convenience flag used by UI and services. */
export const IS_MOCK_MODE = CONFIG.DEVELOPMENT_MODE;
