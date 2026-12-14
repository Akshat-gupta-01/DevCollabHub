// Pure local data layer - uses localStorage/IndexedDB only.
// No external dependencies, no cloud configuration.

const CryptoE2EE = {
  databaseName: 'devcollabhub-device-keys-v1',
  storeName: 'keys',
  databasePromise: null,

  get crypto() {
    return globalThis.crypto && globalThis.crypto.subtle ? globalThis.crypto : null;
  },

  async database() {
    if (!globalThis.indexedDB) throw new Error('This browser cannot securely store a device key.');
    if (!this.databasePromise) {
      this.databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(this.databaseName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(this.storeName, { keyPath: 'userId' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Secure key storage could not be opened.'));
      });
    }
    return this.databasePromise;
  },

  async readIdentity(userId) {
    const database = await this.database();
    return new Promise((resolve, reject) => {
      const request = database.transaction(this.storeName, 'readonly').objectStore(this.storeName).get(userId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Secure key storage could not be read.'));
    });
  },

  async writeIdentity(identity) {
    const database = await this.database();
    return new Promise((resolve, reject) => {
      const request = database.transaction(this.storeName, 'readwrite').objectStore(this.storeName).put(identity);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error || new Error('Secure key storage could not be saved.'));
    });
  },

  async identity(userId) {
    if (!this.crypto) throw new Error('Web Crypto is required for encrypted messages.');
    const stored = await this.readIdentity(userId);
    if (stored && stored.privateKey && stored.publicJwk) return stored;
    const pair = await this.crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      ['deriveBits']
    );
    const identity = {
      userId,
      privateKey: pair.privateKey,
      publicJwk: await this.crypto.subtle.exportKey('jwk', pair.publicKey)
    };
    await this.writeIdentity(identity);
    return identity;
  },

  async publicKey(userId) {
    return (await this.identity(userId)).publicJwk;
  },

  async conversationKey(myId, peerId, peerPublicJwk) {
    if (!peerPublicJwk) throw new Error('This collaborator has not set up encrypted messaging yet.');
    const ownIdentity = await this.identity(myId);
    const peerPublic = await this.crypto.subtle.importKey(
      'jwk',
      peerPublicJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const shared = new Uint8Array(await this.crypto.subtle.deriveBits(
      { name: 'ECDH', public: peerPublic },
      ownIdentity.privateKey,
      256
    ));
    const context = new TextEncoder().encode('devcollabhub:e2ee:v2:' + [myId, peerId].sort().join(':'));
    const material = new Uint8Array(shared.length + context.length);
    material.set(shared);
    material.set(context, shared.length);
    const digest = await this.crypto.subtle.digest('SHA-256', material);
    return this.crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  },

  toBase64(bytes) {
    let text = '';
    bytes.forEach(byte => { text += String.fromCharCode(byte); });
    return btoa(text);
  },

  fromBase64(text) {
    return Uint8Array.from(atob(text), character => character.charCodeAt(0));
  },

  async encrypt(payload, senderId, recipient) {
    const key = await this.conversationKey(senderId, recipient.id, recipient.encryptionPublicKey);
    const iv = this.crypto.getRandomValues(new Uint8Array(12));
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const ciphertext = await this.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
    return { ciphertext: this.toBase64(new Uint8Array(ciphertext)), iv: this.toBase64(iv), version: 2 };
  },

  async decrypt(message, recipientId, sender) {
    const key = await this.conversationKey(recipientId, sender.id, sender.encryptionPublicKey);
    const plaintext = await this.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: this.fromBase64(message.iv) },
      key,
      this.fromBase64(message.ciphertext)
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  }
};

// Supabase client: real Auth (GoTrue) and PostgREST over HTTPS.
// The browser only holds the publishable key. Row level security decides access.
const CloudDB = {
  config: null,
  sessionKey: 'dch_session_v1',

  async init() {
    if (this.config) return { configured: true, provider: 'supabase' };
    let response;
    try {
      response = await fetch('/api/config', { cache: 'no-store' });
    } catch {
      throw new Error('Cannot reach the app server. Start it with "npm start" and open the site on that address.');
    }
    if (!response.ok) throw new Error('Could not read the app configuration.');
    const data = await response.json();
    if (!data.supabaseUrl || !data.supabaseKey) {
      throw new Error('Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the .env file, then restart the server.');
    }
    this.config = {
      url: String(data.supabaseUrl).replace(/\/+$/, ''),
      key: data.supabaseKey
    };
    return { configured: true, provider: 'supabase' };
  },

  getMode() {
    return 'supabase';
  },

  getSession() {
    try {
      const raw = localStorage.getItem(this.sessionKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  setSession(session) {
    if (!session || !session.access_token) return;
    const previous = this.getSession();
    const lifetime = Number(session.expires_in || 3600) * 1000;
    try {
      localStorage.setItem(this.sessionKey, JSON.stringify({
        access_token: session.access_token,
        refresh_token: session.refresh_token || previous?.refresh_token || null,
        expires_at: Date.now() + Math.max(lifetime - 60000, 30000),
        user: session.user || previous?.user || null
      }));
    } catch {}
  },

  clearSession() {
    try { localStorage.removeItem(this.sessionKey); } catch {}
  },

  // One HTTPS call to Supabase. Sends the publishable key as apikey and the
  // signed-in user's token as the bearer token when the call needs a session.
  async request(path, options = {}, sessionRequired) {
    await this.init();
    const needsAuth = Boolean(options.withSession || sessionRequired);
    const session = this.getSession();
    if (needsAuth && !session?.access_token) {
      throw new Error('Your session has expired. Please sign in again.');
    }
    const headers = {
      apikey: this.config.key,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    headers.Authorization = 'Bearer ' + (needsAuth ? session.access_token : this.config.key);

    const response = await fetch(this.config.url + path, {
      method: (options.method || 'GET').toUpperCase(),
      headers,
      body: options.body
    });

    if (response.status === 204) return null;
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }

    if (!response.ok) {
      if (response.status === 401 && needsAuth) {
        this.clearSession();
        throw new Error('Your session has expired. Please sign in again.');
      }
      const payload = data && typeof data === 'object' ? data : {};
      const reason = payload.msg || payload.message || payload.error_description ||
        (typeof payload.error === 'string' ? payload.error : '') || payload.hint;
      throw new Error(reason || ('Request failed (' + response.status + ').'));
    }
    return data;
  },

  auth(path, options) {
    return this.request('/auth/v1' + path, options);
  },

  rest(path, options) {
    return this.request('/rest/v1' + path, options, true);
  },

  rpc(name, values) {
    return this.request('/rest/v1/rpc/' + name, {
      method: 'POST',
      body: JSON.stringify(values),
      headers: { Prefer: 'return=representation' }
    }, true);
  },

  async signUp(email, password, profile) {
    const redirect = encodeURIComponent(window.location.origin + '/auth.html');
    const value = await this.auth('/signup?redirect_to=' + redirect, {
      method: 'POST',
      body: JSON.stringify({ email, password, data: profile })
    });
    if (value?.access_token) this.setSession(value);
    return value;
  },

  async signIn(email, password) {
    const value = await this.auth('/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.setSession(value);
    return value;
  },

  currentUser() {
    return this.auth('/user', { method: 'GET', withSession: true });
  },

  async restoreUser() {
    const session = this.getSession();
    if (!session?.access_token) return null;
    try {
      if (session.expires_at && session.expires_at > Date.now()) {
        return await this.currentUser();
      }
      return await this.refreshSession();
    } catch {
      this.clearSession();
      return null;
    }
  },

  async refreshSession() {
    const session = this.getSession();
    if (!session?.refresh_token) throw new Error('Your session has expired. Please sign in again.');
    const value = await this.auth('/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    this.setSession(value);
    return value.user;
  },

  requestPasswordReset(email) {
    const redirect = encodeURIComponent(window.location.origin + '/auth.html');
    return this.auth('/recover?redirect_to=' + redirect, {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },

  async consumeRecoverySession() {
    const parameters = new URLSearchParams(window.location.hash.slice(1));
    if (parameters.get('type') !== 'recovery' || !parameters.get('access_token')) return false;
    this.setSession({
      access_token: parameters.get('access_token'),
      refresh_token: parameters.get('refresh_token'),
      expires_in: parameters.get('expires_in') || 3600
    });
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    return true;
  },

  updatePassword(password) {
    return this.auth('/user', { method: 'PUT', withSession: true, body: JSON.stringify({ password }) });
  },

  async logout() {
    try { await this.auth('/logout', { method: 'POST', withSession: true }); } catch {}
    this.clearSession();
  },

  // Permanent account deletion runs on the small Node server, which holds the
  // secret key. The browser only sends its own access token.
  async deleteAccount() {
    const session = this.getSession();
    if (!session?.access_token) throw new Error('Your session has expired. Please sign in again.');
    const response = await fetch('/api/delete-account', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session.access_token
      }
    });
    let data = null;
    try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data?.error || 'The account could not be deleted.');
    this.clearSession();
  }
};

const DB = {
  initialized: false,
  authUser: null,
  currentUser: null,
  polling: null,
  cache: null,

  emptyCache() {
    return {
      users: [], projects: [], swipes: { right: [], left: [], super: [] }, swipeHistory: [],
      matches: [], notifications: [], bookmarks: [], applications: [], messages: new Map()
    };
  },

  async init() {
    if (this.initialized) return this.isCloudConnected();
    this.initialized = true;
    this.cache = this.emptyCache();
    this.removeLegacySensitiveData();
    await CloudDB.init();
    this.authUser = await CloudDB.restoreUser();
    if (!this.authUser) return false;
    await this.hydrate();
    await this.ensureProfile();
    await this.setupEncryption();
    this.startPolling();
    return true;
  },

  // Clears leftover keys from the old local-only version of the app.
  removeLegacySensitiveData() {
    try {
      ['dch_users', 'dch_session', 'dch_logins', 'dch_cloud_config', 'dch_projects',
        'dch_auth_session_v2', 'dch_local_demo_seed_v1'].forEach(key => localStorage.removeItem(key));
      Object.keys(localStorage)
        .filter(key => key.startsWith('dch_local_') || key.startsWith('dch_msgs_') ||
          key.startsWith('dch_notifications_') || key.startsWith('dch_matches_') ||
          key.startsWith('dch_swipes_') || key.startsWith('dch_swipe_hist_') ||
          key.startsWith('dch_bookmarks_'))
        .forEach(key => localStorage.removeItem(key));
      sessionStorage.removeItem('dch_auth_session_v2');
    } catch {}
  },

  isCloudConnected() {
    return CloudDB.getMode() === 'supabase';
  },

  isJsonServerConnected() {
    return this.isCloudConnected();
  },

  getSession() {
    return this.currentUser ? { userId: this.currentUser.id } : null;
  },

  setSession(userId) {
    this.currentUser = this.getUser(userId);
  },

  clearSession() {
    this.authUser = null;
    this.currentUser = null;
    this.cache = this.emptyCache();
  },

  getCurrentUser() {
    return this.currentUser;
  },

  async hydrate() {
    const userId = this.authUser?.id;
    if (!userId) return;
    const oldMatches = new Set(this.cache.matches);
    const oldNotifications = new Set(this.cache.notifications.map(item => item.id));
    const oldMessageIds = new Set(Array.from(this.cache.messages.values()).flat().map(item => item.id));
    const id = encodeURIComponent(userId);
    const values = await Promise.all([
      CloudDB.rest('/profiles?select=*'),
      CloudDB.rest('/projects?select=*&order=created_at.desc'),
      CloudDB.rest('/swipes?user_id=eq.' + id + '&select=*&order=created_at.desc'),
      CloudDB.rest('/matches?user_id=eq.' + id + '&select=*'),
      CloudDB.rest('/notifications?target_user_id=eq.' + id + '&select=*&order=created_at.desc'),
      CloudDB.rest('/bookmarks?user_id=eq.' + id + '&select=*'),
      CloudDB.rest('/project_applications?select=*&order=created_at.desc'),
      CloudDB.rest('/messages?or=(from_user_id.eq.' + id + ',to_user_id.eq.' + id + ')&select=*&order=created_at.asc')
    ]);
    const profiles = values[0] || [];
    const projects = values[1] || [];
    const swipes = values[2] || [];
    const matches = values[3] || [];
    const notifications = values[4] || [];
    const bookmarks = values[5] || [];
    const applications = values[6] || [];
    const messages = values[7] || [];
    this.cache.users = profiles.map(row => this.fromProfile(row));
    this.cache.swipes = { right: [], left: [], super: [] };
    this.cache.swipeHistory = swipes.map(row => ({ targetId: row.target_id, direction: row.direction, ts: this.timestamp(row.created_at) }));
    swipes.forEach(row => {
      if (this.cache.swipes[row.direction]) this.cache.swipes[row.direction].push(row.target_id);
    });
    this.cache.matches = matches.map(row => row.matched_user_id);
    this.cache.notifications = notifications.map(row => this.fromNotification(row));
    this.cache.bookmarks = bookmarks.map(row => row.project_id);
    this.cache.applications = applications.map(row => this.fromApplication(row));
    this.cache.projects = projects.map(row => this.fromProject(row));
    this.rebuildProjectApplications();
    this.cache.messages = this.messageMap(messages);
    this.currentUser = this.getUser(userId);
    if (oldMatches.size || oldNotifications.size || oldMessageIds.size) {
      this.cache.matches.filter(id => !oldMatches.has(id)).forEach(id => this.emit('dch:matches:' + userId, [id]));
      this.cache.notifications.filter(item => !oldNotifications.has(item.id)).forEach(item => this.emit('dch_new_notification', item));
      this.cache.messages.forEach((items, key) => {
        if (items.some(item => !oldMessageIds.has(item.id))) this.emit('dch:messages:' + key, items);
      });
    }
  },

  async ensureProfile() {
    if (this.currentUser) return this.currentUser;
    const meta = this.authUser?.user_metadata || {};
    const profile = this.newProfile({
      id: this.authUser.id,
      name: meta.name || 'Developer',
      title: meta.title || 'Developer',
      location: meta.location || '',
      github: meta.github || '',
      experience: meta.experience || 'Mid-level'
    });
    const response = await CloudDB.rest('/profiles', {
      method: 'POST', body: JSON.stringify(this.toProfile(profile)), headers: { Prefer: 'return=representation' }
    });
    const saved = this.fromProfile(Array.isArray(response) ? response[0] : response);
    this.cache.users.push(saved);
    this.currentUser = saved;
    return saved;
  },

  async setupEncryption() {
    const userId = this.currentUser?.id;
    if (!userId) return;
    try {
      const publicKey = await CryptoE2EE.publicKey(userId);
      if (JSON.stringify(publicKey) !== JSON.stringify(this.currentUser.encryptionPublicKey || null)) {
        this.currentUser.encryptionPublicKey = publicKey;
        await this.saveUserProfile(this.currentUser);
      }
    } catch (error) {
      console.warn('Encrypted messaging unavailable:', error.message);
    }
  },

  // Two timers: a light notification poll every 5 seconds, so a connection
  // request appears almost at once, and a full sync every 20 seconds.
  startPolling() {
    if (this.polling || !this.authUser) return;
    this.polling = {
      notifications: window.setInterval(() => {
        if (!document.hidden) this.refreshNotifications().catch(() => {});
      }, 5000),
      full: window.setInterval(() => {
        if (!document.hidden) this.refreshRemote().catch(() => {});
      }, 20000)
    };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.refreshRemote().catch(() => {});
    });
  },

  async refreshNotifications() {
    const userId = this.authUser?.id;
    if (!userId) return;
    const rows = await CloudDB.rest('/notifications?target_user_id=eq.' +
      encodeURIComponent(userId) + '&select=*&order=created_at.desc');
    const known = new Set((this.cache.notifications || []).map(item => item.id));
    const fresh = (rows || []).map(row => this.fromNotification(row));
    this.cache.notifications = fresh;
    fresh.filter(item => !known.has(item.id)).forEach(item => this.emit('dch_new_notification', item));
  },

  async refreshRemote() {
    if (this.authUser) await this.hydrate();
  },

  syncToServer() {
    return this.refreshRemote();
  },

  getUsers() {
    return this.cache?.users || [];
  },

  getUser(id) {
    return this.getUsers().find(user => user.id === id) || null;
  },

  getDiscoverUsers(userId) {
    const swiped = this.getSwipedIds(userId);
    return this.getUsers().filter(user => user.id !== userId && !swiped.includes(user.id));
  },

  async saveUserProfile(user) {
    if (!user || user.id !== this.authUser?.id) throw new Error('You can only update your own profile.');
    const response = await CloudDB.rest('/profiles?id=eq.' + encodeURIComponent(user.id), {
      method: 'PATCH', body: JSON.stringify(this.toProfile(user)), headers: { Prefer: 'return=representation' }
    });
    const saved = this.fromProfile(Array.isArray(response) ? response[0] : response);
    const index = this.cache.users.findIndex(item => item.id === saved.id);
    if (index >= 0) this.cache.users[index] = saved; else this.cache.users.push(saved);
    this.currentUser = saved;
    return saved;
  },

  getUserStatus(userId) {
    return this.getUser(userId)?.status || 'Available to Collab';
  },

  setUserStatus(userId, status) {
    const user = this.getUser(userId);
    if (!user) return;
    user.status = status;
    this.saveUserProfile(user).catch(error => console.warn('Status save failed:', error.message));
  },

  getFeaturedProjects(userId) {
    return this.getUser(userId)?.featuredProjects || [];
  },

  saveFeaturedProjects(userId, projects) {
    const user = this.getUser(userId);
    if (!user) return;
    user.featuredProjects = projects;
    this.saveUserProfile(user).catch(error => console.warn('Featured project save failed:', error.message));
  },

  validatePassword(password) {
    if (typeof password !== 'string' || password.length < 8) throw new Error('Use a password with at least 8 characters.');
  },

  async signUp(input) {
    this.validatePassword(input.password);
    const profile = this.newProfile(input);
    const result = await CloudDB.signUp(input.email.trim().toLowerCase(), input.password, this.toProfile(profile));
    if (!result?.access_token) return { requiresVerification: true };
    this.authUser = result.user || await CloudDB.currentUser();
    this.cache = this.emptyCache();
    await this.hydrate();
    await this.ensureProfile();
    await this.setupEncryption();
    this.startPolling();
    return { user: this.currentUser, requiresVerification: false };
  },

  async login(email, password) {
    await CloudDB.signIn(email.trim().toLowerCase(), password);
    this.authUser = await CloudDB.currentUser();
    this.cache = this.emptyCache();
    await this.hydrate();
    await this.ensureProfile();
    await this.setupEncryption();
    this.startPolling();
    return this.currentUser;
  },

  async logout() {
    await CloudDB.logout();
    this.clearSession();
    window.location.replace('auth.html');
  },

  requestPasswordReset(email) {
    return CloudDB.requestPasswordReset(email.trim().toLowerCase());
  },

  consumeRecoverySession() {
    return CloudDB.consumeRecoverySession();
  },

  async updatePassword(password) {
    this.validatePassword(password);
    await CloudDB.updatePassword(password);
  },

  async deleteAccount() {
    await CloudDB.deleteAccount();
    this.clearSession();
  },

  getSwipedIds(userId) {
    if (userId !== this.authUser?.id) return [];
    return this.cache.swipes.right.concat(this.cache.swipes.left, this.cache.swipes.super);
  },

  getSwipes(userId) {
    return userId === this.authUser?.id ? this.cache.swipes : { right: [], left: [], super: [] };
  },

  getSwipeHistory(userId) {
    return userId === this.authUser?.id ? this.cache.swipeHistory : [];
  },

  async recordSwipe(userId, targetId, direction) {
    if (userId !== this.authUser?.id) throw new Error('You can only record your own swipe.');
    if (!['right', 'left', 'super'].includes(direction)) throw new Error('Invalid swipe direction.');
    const wasMatch = this.cache.matches.includes(targetId);
    const result = await CloudDB.rpc('record_swipe', { target_id: targetId, swipe_direction: direction });
    ['right', 'left', 'super'].forEach(bucket => {
      this.cache.swipes[bucket] = this.cache.swipes[bucket].filter(id => id !== targetId);
    });
    this.cache.swipes[direction].unshift(targetId);
    this.cache.swipeHistory = this.cache.swipeHistory.filter(item => item.targetId !== targetId);
    this.cache.swipeHistory.unshift({ targetId, direction, ts: Date.now() });
    const matched = result === true || result?.is_match === true;
    if (matched && !this.cache.matches.includes(targetId)) {
      this.cache.matches.push(targetId);
      this.emit('dch:matches:' + userId, [targetId]);
    }
    if (wasMatch && !matched) this.cache.matches = this.cache.matches.filter(id => id !== targetId);
    return matched;
  },

  async rewindLastSwipe(userId) {
    if (userId !== this.authUser?.id) return null;
    const latest = this.cache.swipeHistory[0];
    if (!latest) return null;
    await CloudDB.rpc('undo_swipe', { target_id: latest.targetId });
    ['right', 'left', 'super'].forEach(bucket => {
      this.cache.swipes[bucket] = this.cache.swipes[bucket].filter(id => id !== latest.targetId);
    });
    this.cache.swipeHistory.shift();
    this.cache.matches = this.cache.matches.filter(id => id !== latest.targetId);
    return this.getUser(latest.targetId);
  },

  async resetSwipes(userId) {
    if (userId !== this.authUser?.id) return;
    const ids = this.cache.swipeHistory.map(item => item.targetId);
    await Promise.all(ids.map(targetId => CloudDB.rpc('undo_swipe', { target_id: targetId })));
    this.cache.swipes = { right: [], left: [], super: [] };
    this.cache.swipeHistory = [];
    this.cache.matches = [];
  },

  getMatches(userId) {
    return userId === this.authUser?.id ? this.cache.matches : [];
  },

  getMatchedUsers(userId) {
    return this.getMatches(userId).map(id => this.getUser(id)).filter(Boolean);
  },

  listenToMatches(userId, callback) {
    const event = 'dch:matches:' + userId;
    const handler = value => callback(value.detail || []);
    window.addEventListener(event, handler);
    return () => window.removeEventListener(event, handler);
  },

  getNotifications(userId) {
    return userId === this.authUser?.id ? this.cache.notifications : [];
  },

  async addNotification(notification) {
    if (!notification?.targetUserId) return null;
    const item = {
      id: this.uuid(), targetUserId: notification.targetUserId, type: notification.type || 'system',
      title: notification.title || 'New notification', body: notification.body || '', avatar: notification.avatar || '',
      link: notification.link || '', fromUserId: notification.fromUserId || this.authUser?.id || null,
      ts: Date.now(), read: false
    };
    await CloudDB.rest('/notifications', {
      method: 'POST', body: JSON.stringify(this.toNotification(item)), headers: { Prefer: 'return=representation' }
    });
    if (item.targetUserId === this.authUser?.id) {
      this.cache.notifications.unshift(item);
      this.emit('dch_new_notification', item);
    }
    return item;
  },

  async markAllNotificationsRead(userId) {
    if (userId !== this.authUser?.id) return;
    // Connection requests need an answer, so "mark all read" leaves them alone.
    const unread = this.cache.notifications.filter(item => !item.read && item.type !== 'request');
    if (!unread.length) return;
    await CloudDB.rest('/notifications?target_user_id=eq.' + encodeURIComponent(userId) + '&read=eq.false&type=neq.request', {
      method: 'PATCH', body: JSON.stringify({ read: true })
    });
    unread.forEach(item => { item.read = true; });
  },

  async markNotificationRead(notificationId) {
    const item = this.cache.notifications.find(notification => notification.id === notificationId);
    if (!item || item.read) return;
    item.read = true;
    await CloudDB.rest('/notifications?id=eq.' + encodeURIComponent(notificationId), {
      method: 'PATCH', body: JSON.stringify({ read: true })
    });
  },

  getUnreadNotificationCount(userId) {
    return this.getNotifications(userId).filter(item => !item.read).length;
  },

  // Right swipes that wait for this user's answer.
  getConnectionRequests(userId) {
    if (userId !== this.authUser?.id) return [];
    return this.getNotifications(userId)
      .filter(item => item.type === 'request' && !item.read && item.fromUserId)
      .map(item => {
        const user = this.getUser(item.fromUserId);
        if (!user) return null;
        this.ensureAvatar(user);
        return Object.assign({}, user, { notificationId: item.id, requestedAt: item.ts });
      })
      .filter(Boolean);
  },

  async respondToRequest(requesterId, accept) {
    if (!this.authUser?.id) throw new Error('Please sign in again.');
    await CloudDB.rpc('respond_to_request', { requester_id: requesterId, accept: Boolean(accept) });
    await this.hydrate();
    return Boolean(accept);
  },

  getConvoKey(userIdA, userIdB) {
    return [userIdA, userIdB].sort().join('__');
  },

  getMessages(userIdA, userIdB) {
    return this.cache.messages.get(this.getConvoKey(userIdA, userIdB)) || [];
  },

  async addMessage(fromId, toId, text, snippet) {
    if (fromId !== this.authUser?.id) throw new Error('You can only send messages from your own account.');
    const recipient = this.getUser(toId);
    if (!recipient) throw new Error('This collaborator is no longer available.');
    const encrypted = await CryptoE2EE.encrypt({ text, snippet: snippet || null }, fromId, recipient);
    const message = {
      id: this.uuid(), from: fromId, to: toId, ciphertext: encrypted.ciphertext, iv: encrypted.iv,
      encryptionVersion: encrypted.version, isEncrypted: true,
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      ts: Date.now(), read: false, decryptedText: text, decryptedSnippet: snippet || null
    };
    await CloudDB.rest('/messages', {
      method: 'POST', body: JSON.stringify(this.toMessage(message)), headers: { Prefer: 'return=representation' }
    });
    const key = this.getConvoKey(fromId, toId);
    const messages = this.cache.messages.get(key) || [];
    messages.push(message);
    this.cache.messages.set(key, messages);
    this.emit('dch:messages:' + key, messages);
    await this.addNotification({
      targetUserId: toId, type: 'message',
      title: 'New encrypted message from ' + (this.currentUser?.name || 'a developer'),
      body: 'Open DevCollabHub to read it.', avatar: this.currentUser?.avatar || '',
      link: 'chat:' + fromId, fromUserId: fromId
    });
    return message;
  },

  async decryptMessage(message) {
    if (!message) return '';
    if (message.decryptedText !== undefined) return message.decryptedText;
    const peerId = message.from === this.authUser?.id ? message.to : message.from;
    const peer = this.getUser(peerId);
    if (!peer || message.encryptionVersion !== 2) return 'Unable to decrypt this message on this device.';
    try {
      const payload = await CryptoE2EE.decrypt(message, this.authUser.id, peer);
      message.decryptedText = payload.text || '';
      message.decryptedSnippet = payload.snippet || null;
      return message.decryptedText;
    } catch {
      return 'Unable to decrypt this message on this device.';
    }
  },

  listenToMessages(userIdA, userIdB, callback) {
    const key = this.getConvoKey(userIdA, userIdB);
    const event = 'dch:messages:' + key;
    const handler = value => callback(value.detail || []);
    window.addEventListener(event, handler);
    return () => window.removeEventListener(event, handler);
  },

  getUnreadCount(userId) {
    return this.getMatches(userId).reduce((total, matchId) =>
      total + this.getMessages(userId, matchId).filter(message => message.from !== userId && !message.read).length, 0);
  },

  async markMessagesAsRead(userId, partnerId) {
    if (userId !== this.authUser?.id) return false;
    const unread = this.getMessages(userId, partnerId).filter(message => message.from === partnerId && !message.read);
    if (!unread.length) return false;
    await Promise.all(unread.map(message => CloudDB.rest('/messages?id=eq.' + encodeURIComponent(message.id), {
      method: 'PATCH', body: JSON.stringify({ read_at: new Date().toISOString() })
    })));
    unread.forEach(message => { message.read = true; });
    return true;
  },

  getProjects() {
    return this.cache?.projects || [];
  },

  async saveProject(project) {
    if (project.ownerId !== this.authUser?.id) throw new Error('Only the project owner can edit this project.');
    const exists = this.getProjects().some(item => item.id === project.id);
    const response = await CloudDB.rest(exists ? '/projects?id=eq.' + encodeURIComponent(project.id) : '/projects', {
      method: exists ? 'PATCH' : 'POST', body: JSON.stringify(this.toProject(project)), headers: { Prefer: 'return=representation' }
    });
    const saved = this.fromProject(Array.isArray(response) ? response[0] : response);
    const index = this.cache.projects.findIndex(item => item.id === saved.id);
    if (index >= 0) this.cache.projects[index] = saved; else this.cache.projects.unshift(saved);
    this.rebuildProjectApplications();
    return saved;
  },

  async deleteProject(projectId) {
    const project = this.getProjects().find(item => item.id === projectId);
    if (!project || project.ownerId !== this.authUser?.id) throw new Error('Only the project owner can delete this project.');
    await CloudDB.rest('/projects?id=eq.' + encodeURIComponent(projectId), { method: 'DELETE' });
    this.cache.projects = this.cache.projects.filter(item => item.id !== projectId);
  },

  getBookmarkedProjectIds(userId) {
    return userId === this.authUser?.id ? this.cache.bookmarks : [];
  },

  async toggleBookmarkProject(userId, projectId) {
    if (userId !== this.authUser?.id) return false;
    const exists = this.cache.bookmarks.includes(projectId);
    if (exists) {
      await CloudDB.rest('/bookmarks?user_id=eq.' + encodeURIComponent(userId) + '&project_id=eq.' + encodeURIComponent(projectId), {
        method: 'DELETE'
      });
      this.cache.bookmarks = this.cache.bookmarks.filter(id => id !== projectId);
      return false;
    }
    await CloudDB.rest('/bookmarks', { method: 'POST', body: JSON.stringify({ user_id: userId, project_id: projectId }) });
    this.cache.bookmarks.push(projectId);
    return true;
  },

  isProjectBookmarked(userId, projectId) {
    return this.getBookmarkedProjectIds(userId).includes(projectId);
  },

  getProjectApplications(projectId) {
    return this.cache.applications.filter(item => item.projectId === projectId);
  },

  async applyToProject(projectId) {
    const project = this.getProjects().find(item => item.id === projectId);
    if (!project) throw new Error('This project is no longer available.');
    if (project.ownerId === this.authUser.id) throw new Error('You already own this project.');
    if (this.cache.applications.some(item => item.projectId === projectId && item.applicantId === this.authUser.id)) {
      throw new Error('You have already applied to this project.');
    }
    const response = await CloudDB.rest('/project_applications', {
      method: 'POST', body: JSON.stringify({ project_id: projectId, applicant_id: this.authUser.id }), headers: { Prefer: 'return=representation' }
    });
    this.cache.applications.unshift(this.fromApplication(Array.isArray(response) ? response[0] : response));
    this.rebuildProjectApplications();
    await this.addNotification({
      targetUserId: project.ownerId, type: 'project_apply', title: 'New project applicant',
      body: this.currentUser.name + ' applied to join "' + project.title + '".', avatar: this.currentUser.avatar || '',
      link: 'project:' + project.id, fromUserId: this.authUser.id
    });
  },

  async updateApplicantStatus(projectId, applicantId, status) {
    if (!['Pending', 'Accepted', 'Declined'].includes(status)) throw new Error('Invalid application status.');
    const project = this.getProjects().find(item => item.id === projectId);
    if (!project || project.ownerId !== this.authUser?.id) throw new Error('Only the project owner can review applicants.');
    await CloudDB.rest('/project_applications?project_id=eq.' + encodeURIComponent(projectId) + '&applicant_id=eq.' + encodeURIComponent(applicantId), {
      method: 'PATCH', body: JSON.stringify({ status: status.toLowerCase() })
    });
    const application = this.cache.applications.find(item => item.projectId === projectId && item.applicantId === applicantId);
    if (application) application.status = status;
    this.rebuildProjectApplications();
  },

  getStats() {
    return { users: this.getUsers().length, projects: this.getProjects().length, matches: this.cache?.matches.length || 0 };
  },

  generateAvatar(initials, color) {
    if (!globalThis.document) return '';
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    const context = canvas.getContext('2d');
    context.fillStyle = color || '#3b82f6';
    context.fillRect(0, 0, 200, 200);
    context.fillStyle = '#fff';
    context.font = 'bold 72px Inter, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(initials || '?', 100, 108);
    return canvas.toDataURL();
  },

  ensureAvatar(user) {
    if (user && !user.avatar) {
      user.avatar = this.generateAvatar(user.initials || (user.name || '??').slice(0, 2).toUpperCase(), user.color || '#3b82f6');
    }
    return user;
  },

  newProfile(input) {
    const name = (input.name || 'Developer').trim();
    const colors = ['#3b82f6', '#60a5fa', '#8b5cf6', '#a78bfa', '#06b6d4', '#22d3ee'];
    return {
      id: input.id || null, name, title: (input.title || 'Developer').trim(), location: (input.location || '').trim(),
      github: (input.github || '').trim().replace(/^@/, ''), experience: input.experience || 'Mid-level',
      bio: '', skills: [], lookingFor: [], availability: 'Flexible', status: 'Available to Collab', featuredProjects: [],
      initials: name.split(/\s+/).filter(Boolean).map(word => word[0]).slice(0, 2).join('').toUpperCase(),
      color: colors[Math.floor(Math.random() * colors.length)], avatar: null, avatarCustom: false, joinedAt: Date.now(),
      projects: 0, profileComplete: false, website: '', linkedin: '', encryptionPublicKey: null
    };
  },

  fromProfile(row) {
    if (!row) return null;
    const profile = {
      id: row.id, name: row.name, title: row.title, location: row.location || '', github: row.github || '',
      experience: row.experience || 'Mid-level', bio: row.bio || '', skills: row.skills || [],
      lookingFor: row.looking_for || [], availability: row.availability || 'Flexible', status: row.status || 'Available to Collab',
      featuredProjects: row.featured_projects || [], initials: row.initials || '', color: row.color || '#3b82f6',
      avatar: row.avatar || null, avatarCustom: Boolean(row.avatar_custom), joinedAt: this.timestamp(row.created_at),
      projects: row.projects_count || 0, profileComplete: Boolean(row.profile_complete), website: row.website || '',
      linkedin: row.linkedin || '', encryptionPublicKey: row.encryption_public_key || null
    };
    if (profile.id === this.authUser?.id) profile.email = this.authUser.email || '';
    return profile;
  },

  toProfile(user) {
    return {
      id: user.id || undefined, name: user.name?.trim() || 'Developer', title: user.title?.trim() || 'Developer',
      location: user.location?.trim() || '', github: user.github?.trim() || '', experience: user.experience || 'Mid-level',
      bio: user.bio || '', skills: user.skills || [], looking_for: user.lookingFor || [],
      availability: user.availability || 'Flexible', status: user.status || 'Available to Collab',
      featured_projects: user.featuredProjects || [], initials: user.initials || '', color: user.color || '#3b82f6',
      avatar: user.avatar || null, avatar_custom: Boolean(user.avatarCustom), projects_count: Number(user.projects || 0),
      profile_complete: Boolean(user.profileComplete), website: user.website || '', linkedin: user.linkedin || '',
      encryption_public_key: user.encryptionPublicKey || null
    };
  },

  fromProject(row) {
    const owner = this.getUser(row.owner_id);
    return {
      id: row.id, ownerId: row.owner_id, owner: owner?.name || 'Developer', title: row.title, description: row.description || '',
      stack: row.stack || [], rolesNeeded: row.roles_needed || [], type: row.type || 'project', capacity: row.capacity || 4,
      github: row.github || null, applicants: [], applicantStatuses: {}, applications: [], createdAt: this.timestamp(row.created_at)
    };
  },

  toProject(project) {
    return {
      id: project.id, owner_id: project.ownerId, title: project.title, description: project.description || '',
      stack: project.stack || [], roles_needed: project.rolesNeeded || [], type: project.type || 'project',
      capacity: Math.max(1, Number(project.capacity || 4)), github: project.github || null
    };
  },

  fromApplication(row) {
    return {
      projectId: row.project_id, applicantId: row.applicant_id,
      status: (row.status || 'pending').replace(/^./, value => value.toUpperCase()),
      createdAt: this.timestamp(row.created_at)
    };
  },

  rebuildProjectApplications() {
    this.cache.projects.forEach(project => {
      const applications = this.cache.applications.filter(item => item.projectId === project.id).map(item => Object.assign({}, item, {
        name: this.getUser(item.applicantId)?.name || 'Developer'
      }));
      project.applications = applications;
      project.applicants = applications.map(item => item.name);
      project.applicantStatuses = Object.fromEntries(applications.map(item => [item.name, item.status]));
      project.applicantIds = Object.fromEntries(applications.map(item => [item.name, item.applicantId]));
      project.applicantStatusesById = Object.fromEntries(applications.map(item => [item.applicantId, item.status]));
      project.owner = this.getUser(project.ownerId)?.name || project.owner || 'Developer';
    });
  },

  fromNotification(row) {
    return {
      id: row.id, targetUserId: row.target_user_id, type: row.type, title: row.title, body: row.body,
      avatar: row.avatar || '', link: row.link || '', fromUserId: row.from_user_id,
      ts: this.timestamp(row.created_at), read: Boolean(row.read)
    };
  },

  toNotification(item) {
    return {
      id: item.id, target_user_id: item.targetUserId, type: item.type, title: item.title, body: item.body,
      avatar: item.avatar || '', link: item.link || '', from_user_id: item.fromUserId,
      read: Boolean(item.read), created_at: new Date(item.ts || Date.now()).toISOString()
    };
  },

  fromMessage(row) {
    return {
      id: row.id, from: row.from_user_id, to: row.to_user_id, ciphertext: row.ciphertext, iv: row.iv,
      encryptionVersion: row.encryption_version, isEncrypted: true,
      time: new Date(row.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      ts: this.timestamp(row.created_at), read: Boolean(row.read_at)
    };
  },

  toMessage(message) {
    return {
      id: message.id, from_user_id: message.from, to_user_id: message.to, ciphertext: message.ciphertext,
      iv: message.iv, encryption_version: message.encryptionVersion
    };
  },

  messageMap(rows) {
    const map = new Map();
    rows.map(row => this.fromMessage(row)).forEach(message => {
      const key = this.getConvoKey(message.from, message.to);
      const messages = map.get(key) || [];
      messages.push(message);
      map.set(key, messages);
    });
    return map;
  },

  timestamp(value) {
    const result = new Date(value || Date.now()).getTime();
    return Number.isFinite(result) ? result : Date.now();
  },

  uuid() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, value => {
      const random = Math.floor(Math.random() * 16);
      return (value === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
  },

  emit(event, detail) {
    window.dispatchEvent(new CustomEvent(event, { detail }));
  }
};

const SKILL_COLORS = {
  'React': '#61DAFB', 'Vue': '#42B883', 'Angular': '#DD0031', 'Node.js': '#68A063',
  'Python': '#3776AB', 'Django': '#092E20', 'FastAPI': '#009688', 'Go': '#00ADD8',
  'Rust': '#DEA584', 'TypeScript': '#3178C6', 'JavaScript': '#F7DF1E', 'Java': '#ED8B00',
  'Kotlin': '#7F52FF', 'Swift': '#FA7343', 'Flutter': '#54C5F8', 'Docker': '#2496ED',
  'Kubernetes': '#326CE5', 'AWS': '#FF9900', 'GCP': '#4285F4', 'Firebase': '#FFCA28',
  'MongoDB': '#47A248', 'PostgreSQL': '#336791', 'GraphQL': '#E535AB', 'AI/ML': '#8b5cf6',
  'PyTorch': '#EE4C2C', 'TensorFlow': '#FF6F00', 'DevOps': '#3b82f6', 'Mobile': '#9C27B0',
  'Figma': '#F24E1E', 'Next.js': '#06b6d4', 'Svelte': '#FF3E00', 'Three.js': '#049EF4',
  'Redis': '#DC382D', 'Spring Boot': '#6DB33B', 'Laravel': '#FF2D20', 'Ruby': '#CC342D',
  'C++': '#00599C', 'C#': '#239120', '.NET': '#512BD4', 'HTML': '#E34F26', 'CSS': '#1572B6',
  'Git': '#F05032'
};

function skillColor(skill) {
  return SKILL_COLORS[skill] || '#3b82f6';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CryptoE2EE, CloudDB, DB, skillColor };
}

// Browser global export
if (typeof window !== 'undefined') {
  window.CryptoE2EE = CryptoE2EE;
  window.CloudDB = CloudDB;
  window.DB = DB;
  window.skillColor = skillColor;
}