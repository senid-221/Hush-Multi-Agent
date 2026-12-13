export interface HushUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL?: string | null;
  roleId?: string;
}

type AuthListener = (user: HushUser | null) => void;

export const auth: { currentUser: HushUser | null } = { currentUser: null };

export const isGoogleOAuthConfigured = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

export function onAuthStateChanged(
  _auth: typeof auth,
  listener: AuthListener
): () => void {
  let active = true;
  const load = async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('Unable to read HUSH session.');
      const data = await response.json() as {
        actor?: { uid: string; email: string | null; emailVerified: boolean; displayName: string | null; role?: string; isGuest: boolean };
      };
      let user: HushUser | null = null;
      if (data.actor && !data.actor.isGuest && data.actor.emailVerified) {
        user = {
          uid: data.actor.uid,
          email: data.actor.email,
          emailVerified: true,
          displayName: data.actor.displayName,
          roleId: data.actor.role,
        };
        try {
          const profileResponse = await fetch('/api/auth/profile', { credentials: 'same-origin' });
          if (profileResponse.ok) {
            const profileData = await profileResponse.json() as { profile?: { photoURL?: string | null; displayName?: string } };
            user.photoURL = profileData.profile?.photoURL || null;
            user.displayName = profileData.profile?.displayName || user.displayName;
          }
        } catch {
          // The authenticated session remains usable if profile loading fails.
        }
      }
      if (active) {
        auth.currentUser = user;
        listener(user);
      }
    } catch {
      if (active) {
        auth.currentUser = null;
        listener(null);
      }
    }
  };
  void load();
  return () => { active = false; };
}

export async function signInWithGoogle(): Promise<void> {
  if (!isGoogleOAuthConfigured) {
    throw new Error('Google sign-in is not configured. Set VITE_GOOGLE_CLIENT_ID in the frontend environment.');
  }
  window.location.assign('/api/auth/google');
}

export async function signOutUser(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  auth.currentUser = null;
  window.location.reload();
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  return {};
}
