export interface HushUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL?: string | null;
}

function guestSessionId() {
  if (typeof window === 'undefined') return 'hush-server';
  const key = 'hush-session-id';
  let id = window.localStorage.getItem(key);
  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    id = `sess-${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    try { window.localStorage.setItem(key, id); } catch { /* private browsing */ }
  }
  return id;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  return { 'x-hush-session': guestSessionId() };
}

export function signInWithGoogle(): void {
  window.location.assign('/api/auth/google');
}

export async function signOutUser(): Promise<void> {
  const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  if (!response.ok) throw new Error('Unable to sign out. Please try again.');
  window.location.assign('/');
}

export async function getCurrentUser(): Promise<HushUser | null> {
  const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
  if (!response.ok) throw new Error('Unable to load account session.');
  const data = await response.json() as { actor?: HushUser & { isGuest?: boolean } };
  const actor = data.actor;
  if (!actor || actor.isGuest || !actor.emailVerified) return null;
  return actor;
}
