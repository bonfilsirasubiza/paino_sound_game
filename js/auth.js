// ---------------------------------------------------------------------------
// AuthProvider interface + a local-only (no account) implementation.
//
// The build ships no backend and no login: the "profile" is an anonymous
// local id stored on-device. A real provider (Firebase / Play Games) can be
// dropped in later behind the same interface. No network calls are made.
// ---------------------------------------------------------------------------

const KEY = 'ishema_profile';

/** Contract every auth provider must satisfy. */
export class AuthProvider {
  /** @returns {Promise<{id:string, name:string, anonymous:boolean}>} */
  async signIn() { throw new Error('not implemented'); }
  /** @returns {{id:string, name:string, anonymous:boolean}|null} */
  getProfile() { throw new Error('not implemented'); }
  async signOut() { throw new Error('not implemented'); }
}

export class LocalAuthProvider extends AuthProvider {
  constructor() {
    super();
    this._profile = this._read();
  }

  _read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return null;
  }

  _write(p) {
    this._profile = p;
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    return p;
  }

  getProfile() { return this._profile; }

  async signIn() {
    if (this._profile) return this._profile;
    const id = 'local_' + Math.random().toString(36).slice(2, 10);
    return this._write({ id, name: '', anonymous: true });
  }

  async signOut() {
    this._profile = null;
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }
}

export const auth = new LocalAuthProvider();
export default auth;
