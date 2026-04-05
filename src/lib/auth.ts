const STORAGE_KEY = 'noted:auth';
const ACCESS_TOKEN = process.env.NEXT_PUBLIC_ACCESS_TOKEN || '';

/** Check if user is authenticated */
export function isAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  // No token configured = open access
  if (!ACCESS_TOKEN) return true;
  return localStorage.getItem(STORAGE_KEY) === ACCESS_TOKEN;
}

/** Attempt authentication with a token */
export function authenticate(token: string): boolean {
  if (!ACCESS_TOKEN) return true;
  if (token === ACCESS_TOKEN) {
    localStorage.setItem(STORAGE_KEY, token);
    return true;
  }
  return false;
}

/** Clear authentication */
export function logout(): void {
  localStorage.removeItem(STORAGE_KEY);
}
