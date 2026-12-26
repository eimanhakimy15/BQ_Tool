// Login Google (Google Identity Services). Token disimpan untuk tab ni sahaja.
import { GOOGLE_CLIENT_ID } from './config.js';

const DRIVE = 'https://www.googleapis.com/auth/drive.file';
const KEY = 'bq.session';
let session = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');

export const configured = Boolean(GOOGLE_CLIENT_ID);
const fresh = () => session && session.expires > Date.now();
export const user = () => (configured && fresh() ? session : null);

// Dimuatkan awal, supaya popup login boleh dibuka terus bila butang ditekan.
if (configured && !window.google?.accounts) {
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true }));
}

export function signIn() {
  return new Promise((resolve, reject) => {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) return reject(new Error('Google belum siap dimuatkan. Semak internet, lepas tu cuba lagi'));
    oauth.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: `openid email profile ${DRIVE}`,
      login_hint: session?.email,
      callback: async reply => {
        try {
          if (reply.error) throw new Error(`Login Google gagal (${reply.error})`);
          if (!oauth.hasGrantedAllScopes(reply, DRIVE)) throw new Error('Kena tandakan kebenaran Google Drive masa log masuk');
          const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${reply.access_token}` } });
          if (!res.ok) throw new Error('Tak dapat baca akaun Google');
          const { email, name } = await res.json();
          // Tolak seminit supaya token tak mati di tengah simpan.
          session = { token: reply.access_token, expires: Date.now() + (reply.expires_in - 60) * 1000, email, name: name ?? email };
          sessionStorage.setItem(KEY, JSON.stringify(session));
          resolve(session);
        } catch (error) { reject(error); }
      },
      error_callback: () => reject(new Error('Tetingkap login ditutup atau disekat browser')),
    }).requestAccessToken();
  });
}

export const token = async () => (fresh() ? session : await signIn()).token;

export function signOut() {
  session = null;
  sessionStorage.removeItem(KEY);
}
