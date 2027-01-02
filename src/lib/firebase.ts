import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('lifeos_vb_seen_uid');
    }
  } catch {
    // ignore storage errors
  }
  return signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const method = (init.method || 'GET').toUpperCase();
  const isIdempotent = method === 'GET' || method === 'HEAD';
  const reqInit: RequestInit = { ...init, credentials: init.credentials ?? 'include', headers };
  try {
    return await fetch(input, reqInit);
  } catch (err) {
    if (isIdempotent && err instanceof TypeError && (typeof navigator === 'undefined' || navigator.onLine)) {
      await new Promise((r) => setTimeout(r, 400));
      return fetch(input, reqInit);
    }
    throw err;
  }
}
