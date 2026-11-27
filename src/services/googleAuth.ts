import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  getAdditionalUserInfo,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
  UserCredential,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
];

const provider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.addScope('email');
provider.addScope('profile');
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Access token is strictly kept in memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedUserEmail: string | null = null;

function extractEmailFromFirebaseUser(
  user: User | null | undefined,
  credResult?: UserCredential
): string | null {
  if (user?.email?.trim()) return user.email.trim();
  const providerEmail = user?.providerData?.find((p) => p?.email?.trim())?.email;
  if (providerEmail?.trim()) return providerEmail.trim();
  if (credResult) {
    try {
      const info = getAdditionalUserInfo(credResult);
      const profileEmail = (info?.profile as { email?: string } | undefined)?.email;
      if (profileEmail?.trim()) return profileEmail.trim();
    } catch {
      // ignore additionalUserInfo parse errors
    }
  }
  return null;
}

async function resolveGoogleAccountEmail(
  user: User,
  accessToken: string,
  credResult?: UserCredential
): Promise<string | null> {
  const direct = extractEmailFromFirebaseUser(user, credResult);
  if (direct) {
    cachedUserEmail = direct;
    return direct;
  }
  if (cachedUserEmail) return cachedUserEmail;

  // Fallback 1: Drive About API (uses already-granted drive scopes)
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (res.ok) {
      const data = (await res.json()) as { user?: { emailAddress?: string } };
      const driveEmail = data.user?.emailAddress?.trim();
      if (driveEmail) {
        cachedUserEmail = driveEmail;
        return driveEmail;
      }
    }
  } catch {
    // ignore network/API errors
  }

  // Fallback 2: Google OAuth2 UserInfo endpoint
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { email?: string };
      const infoEmail = data.email?.trim();
      if (infoEmail) {
        cachedUserEmail = infoEmail;
        return infoEmail;
      }
    }
  } catch {
    // ignore network/API errors
  }

  return null;
}

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string, email: string | null) => void,
  onAuthDisconnected?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      const token = cachedAccessToken;
      void resolveGoogleAccountEmail(user, token).then((email) => {
        onAuthSuccess?.(user, token, email);
      });
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedUserEmail = null;
      onAuthDisconnected?.();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
  email: string | null;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el token de acceso de Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    const email = await resolveGoogleAccountEmail(result.user, cachedAccessToken, result);
    return { user: result.user, accessToken: cachedAccessToken, email };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  cachedUserEmail = null;
};

export const googleSignOut = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  cachedUserEmail = null;
};
