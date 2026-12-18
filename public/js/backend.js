// One interface, two implementations: Firebase (Auth + Firestore) or a local-only demo store.
import { firebaseConfig, isConfigured, appCheck } from './firebase-config.js';

export const USERNAME_RE = /^[a-z0-9_]{3,16}$/;
const FB = 'https://www.gstatic.com/firebasejs/10.14.1';

const ls = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};

function nextStats(profile, entry) {
  const today = entry.date; // the puzzle's day, which can be before the day it is sent
  const totals = { totalPoints: (profile.totalPoints || 0) + entry.score, solved: (profile.solved || 0) + 1 };
  // a result sent late, after a newer day was recorded, must not move the streak backwards
  if (profile.lastDate > today) return { streak: profile.streak, bestStreak: profile.bestStreak, lastDate: profile.lastDate, ...totals };
  const yesterday = (() => { const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() - 1); return d.toLocaleDateString('sv'); })();
  let streak = profile.streak || 0;
  if (profile.lastDate !== today) streak = profile.lastDate === yesterday ? streak + 1 : 1;
  return {
    streak, bestStreak: Math.max(profile.bestStreak || 0, streak), lastDate: today, ...totals,
  };
}

// Records written by other players are untrusted input: anyone can write to Firestore with their own
// sign-in, bypassing this app. Everything read for display is rebuilt here from known fields with known
// types, so no stored value can reach the page as markup. (firestore.rules enforces the same shapes.)
const num = (v, lo, hi, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const int = (v, lo, hi, d = 0) => Math.round(num(v, lo, hi, d));
const name = (v) => (typeof v === 'string' && /^[a-z0-9_]{3,16}$/.test(v) ? v : 'player');
const id = (v) => (typeof v === 'string' ? v.slice(0, 128) : '');
export const cleanEntry = (e = {}) => ({
  uid: id(e.uid), username: name(e.username), avatar: int(e.avatar, 0, 8),
  score: int(e.score, 0, 1000), sortKey: num(e.sortKey, 0, 1e13), adj: num(e.adj, 0, 1e9), ms: int(e.ms, 0, 1e9),
  mistakes: int(e.mistakes, 0, 3), hints: int(e.hints, 0, 999), stars: int(e.stars, 1, 3, 1),
  ...(['easy', 'moderate', 'hard'].includes(e.diff) ? { diff: e.diff } : {}),
});
export const cleanUser = (u = {}) => ({
  uid: id(u.uid), username: name(u.username), avatar: int(u.avatar, 0, 8),
  streak: int(u.streak, 0, 1e5), bestStreak: int(u.bestStreak, 0, 1e5), totalPoints: int(u.totalPoints, 0, 1e9), solved: int(u.solved, 0, 1e6),
});

// ---------------- Local demo ----------------
function localBackend() {
  const users = () => ls.get('purr:users', {});
  let me = null;
  return {
    mode: 'local',
    async init() { me = ls.get('purr:me'); return me ? users()[me] || null : null; },
    async usernameAvailable(name) { return !Object.values(users()).some((u) => u.username === name); },
    async createProfile(username, avatar) {
      if (!(await this.usernameAvailable(username))) throw new Error('taken');
      const uid = 'local-' + Math.random().toString(36).slice(2, 10);
      const p = { uid, username, avatar, streak: 0, bestStreak: 0, totalPoints: 0, solved: 0, lastDate: null };
      const u = users(); u[uid] = p; ls.set('purr:users', u); ls.set('purr:me', uid); me = uid;
      return p;
    },
    async setAvatar(avatar) { const u = users(); u[me].avatar = avatar; ls.set('purr:users', u); return u[me]; },
    async submit(dayId, entry) {
      const key = 'purr:entries:' + dayId; const all = ls.get(key, {});
      if (all[me]) throw new Error('already');
      all[me] = { ...entry, uid: me, username: users()[me].username }; ls.set(key, all);
      const u = users(); u[me] = { ...u[me], ...nextStats(u[me], entry) }; ls.set('purr:users', u);
      return u[me];
    },
    async board(dayId) { return Object.values(ls.get('purr:entries:' + dayId, {})).map(cleanEntry).sort((a, b) => a.sortKey - b.sortKey).slice(0, 50); },
    async points(uids) { const u = users(); return Object.fromEntries(uids.filter((k) => u[k]).map((k) => [k, u[k].totalPoints || 0])); },
    async findUser(name) { const u = Object.values(users()).find((x) => x.username === name); return u ? cleanUser(u) : null; },
    async searchUsers(prefix) { return Object.values(users()).filter((u) => u.username.startsWith(prefix)).slice(0, 6).map(cleanUser); },
    async friends() { const u = users(); return ls.get('purr:friends:' + me, []).filter((k) => u[k]).map((k) => cleanUser(u[k])); },
    // Requests wait in the receiver's list until they accept or decline; accepting makes the friendship mutual.
    async requests() { return ls.get('purr:reqs:' + me, []).map((r) => ({ uid: id(r.uid), username: name(r.username), avatar: int(r.avatar, 0, 8) })); },
    async sendRequest(to) { // `to`: the player being asked (from findUser or searchUsers)
      const k = 'purr:reqs:' + to.uid, l = ls.get(k, []);
      if (l.some((r) => r.uid === me)) throw new Error('pending');
      ls.set(k, [...l, { uid: me, username: users()[me].username, avatar: users()[me].avatar }]);
      ls.set('purr:sent:' + me, [...ls.get('purr:sent:' + me, []), { uid: to.uid, username: to.username, avatar: to.avatar, at: Date.now() }]);
    },
    async sent() { return ls.get('purr:sent:' + me, []).map((r) => ({ uid: id(r.uid), username: name(r.username), avatar: int(r.avatar, 0, 8), at: num(r.at, 0, 1e14) })); },
    async acceptRequest(from) {
      for (const [a, b] of [[me, from], [from, me]]) { const k = 'purr:friends:' + a, l = ls.get(k, []); if (!l.includes(b)) ls.set(k, [...l, b]); }
      ls.set('purr:reqs:' + me, ls.get('purr:reqs:' + me, []).filter((r) => r.uid !== from));
      ls.set('purr:sent:' + from, ls.get('purr:sent:' + from, []).filter((r) => r.uid !== me));
    },
    async declineRequest(from) {
      ls.set('purr:reqs:' + me, ls.get('purr:reqs:' + me, []).filter((r) => r.uid !== from));
      ls.set('purr:sent:' + from, ls.get('purr:sent:' + from, []).filter((r) => r.uid !== me));
    },
    async cancelRequest(to) {
      ls.set('purr:reqs:' + to, ls.get('purr:reqs:' + to, []).filter((r) => r.uid !== me));
      ls.set('purr:sent:' + me, ls.get('purr:sent:' + me, []).filter((r) => r.uid !== to));
    },
    async removeFriend(fid) { for (const [a, b] of [[me, fid], [fid, me]]) { const k = 'purr:friends:' + a; ls.set(k, ls.get(k, []).filter((x) => x !== b)); } },
    async entriesOf(who) {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k.startsWith('purr:entries:')) continue;
        const e = ls.get(k, {})[who], dayId = k.slice(13);
        if (e) out.push({ date: dayId.slice(0, 10), game: dayId.slice(11), ...cleanEntry(e) });
      }
      return out;
    },
    async season() { return Object.values(users()).map(cleanUser).sort((a, b) => b.totalPoints - a.totalPoints).slice(0, 50); },
    async signOut() { ls.set('purr:me', null); me = null; },
  };
}

// ---------------- Firebase ----------------
// App Check attaches a short-lived proof to every Firestore request that it comes from this site.
// It must start before Auth and Firestore are used. On localhost it runs in debug mode: the browser
// console prints a debug token to register under App Check > Apps > Manage debug tokens.
async function startAppCheck(app) {
  if (!appCheck?.siteKey) return;
  try {
    const AC = await import(`${FB}/firebase-app-check.js`);
    if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    const provider = appCheck.provider === 'v3' ? new AC.ReCaptchaV3Provider(appCheck.siteKey) : new AC.ReCaptchaEnterpriseProvider(appCheck.siteKey);
    AC.initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check could not start', e); }
}

async function firebaseBackend() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${FB}/firebase-app.js`), import(`${FB}/firebase-auth.js`), import(`${FB}/firebase-firestore.js`),
  ]);
  // The redirect sign-in must run on the site's own domain (Firebase Hosting serves /__/auth there), or browsers drop its state.
  const app = initializeApp({ ...firebaseConfig, authDomain: location.hostname.endsWith('.web.app') ? location.hostname : firebaseConfig.authDomain });
  await startAppCheck(app);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let uid = null, profile = null;
  // Profiles for a list of players (Firestore 'in' takes 30 ids at a time).
  const profiles = async (uids) => {
    const out = [], ids = [...new Set(uids)].filter(Boolean);
    for (let i = 0; i < ids.length; i += 30) {
      const q = F.query(F.collection(db, 'users'), F.where(F.documentId(), 'in', ids.slice(i, i + 30)));
      (await F.getDocs(q)).docs.forEach((d) => out.push({ ...cleanUser(d.data()), uid: d.id }));
    }
    return out;
  };
  // Requests sent before senders kept a copy have none, so the sender's "Requests you sent" list misses them.
  // The receiver can write that copy (the rules allow it while the request exists). One try per request per device.
  const BEFORE_COPIES = Date.parse('2026-12-19T00:00:00Z');
  const backfillSent = (list) => {
    const k = 'purr:sentfix:' + uid, done = ls.get(k, []);
    const todo = list.filter((r) => r.at < BEFORE_COPIES && !done.includes(r.uid));
    if (!todo.length) return;
    ls.set(k, [...done, ...todo.map((r) => r.uid)].slice(-200));
    for (const r of todo) F.setDoc(F.doc(db, 'users', r.uid, 'sent', uid), { username: profile.username, avatar: profile.avatar || 0, at: r.at }).catch(() => {});
  };
  const NO_POPUP = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'];
  // Google refuses sign-in inside the in-app browsers of social apps; no popup or redirect gets around that.
  const guardInApp = () => { if (/FBAN|FBAV|Instagram|Snapchat|TikTok|MicroMessenger|Line\/|; wv\)/i.test(navigator.userAgent)) throw Object.assign(new Error('inapp'), { inapp: true }); };
  const redirect = async (kind, go) => { try { sessionStorage.setItem('purr:oauth', kind); } catch {} await go(); return new Promise(() => {}); }; // the page leaves; never resolve

  return {
    mode: 'firebase',
    back: null, // 'link' or 'in' when this page load is the return from a redirect sign-in
    async init() {
      try { this.back = sessionStorage.getItem('purr:oauth'); sessionStorage.removeItem('purr:oauth'); } catch {}
      try { await A.getRedirectResult(auth); } catch (e) {
        if (e.code === 'auth/credential-already-in-use') { // that Google account already has a player: switch to it
          try { await A.signInWithCredential(auth, A.GoogleAuthProvider.credentialFromError(e)); this.back = 'in'; } catch {}
        } else this.back = null;
      }
      uid = await new Promise((res, rej) => {
        const off = A.onAuthStateChanged(auth, async (u) => {
          off();
          if (u) return res(u.uid);
          try { res((await A.signInAnonymously(auth)).user.uid); } catch (e) { rej(e); }
        });
      });
      // A missing Firestore database makes reads hang, so fail loudly instead of spinning forever.
      const snap = await Promise.race([
        F.getDoc(F.doc(db, 'users', uid)),
        new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('Firestore not reachable'), { code: 'petdoku/firestore-unavailable' })), 10000)),
      ]);
      return (profile = snap.exists() ? snap.data() : null);
    },
    async usernameAvailable(name) { return !(await F.getDoc(F.doc(db, 'usernames', name))).exists(); },
    async createProfile(username, avatar) {
      const p = { uid, username, avatar, streak: 0, bestStreak: 0, totalPoints: 0, solved: 0, lastDate: null, createdAt: Date.now() };
      const b = F.writeBatch(db); // atomic: fails if the name is already claimed
      b.set(F.doc(db, 'usernames', username), { uid, createdAt: Date.now() });
      b.set(F.doc(db, 'users', uid), p);
      try { await b.commit(); } catch (e) { throw new Error('taken'); }
      return (profile = p);
    },
    async setAvatar(avatar) { await F.updateDoc(F.doc(db, 'users', uid), { avatar }); return (profile = { ...profile, avatar }); },
    // A transaction reads the profile from the server, so stats cannot be stale after a solve in another
    // tab or device. It fails (does not queue) when offline, and the app sends the result again later.
    async submit(dayId, entry) {
      const userRef = F.doc(db, 'users', uid), entryRef = F.doc(db, 'days', dayId, 'entries', uid);
      return (profile = await F.runTransaction(db, async (tx) => {
        const me = (await tx.get(userRef)).data();
        if ((await tx.get(entryRef)).exists()) throw new Error('already');
        const stats = { ...nextStats(me, entry), lastGame: dayId }; // lastGame lets the rules tie these stats to the new entry
        tx.set(entryRef, { ...entry, uid, username: me.username });
        tx.update(userRef, stats);
        return { ...me, ...stats };
      }));
    },
    async board(dayId) {
      const q = F.query(F.collection(db, 'days', dayId, 'entries'), F.orderBy('sortKey'), F.limit(50));
      return (await F.getDocs(q)).docs.map((d) => cleanEntry(d.data()));
    },
    // totalPoints for a list of players (Firestore 'in' takes 30 ids at a time), to show their level
    async points(uids) { return Object.fromEntries((await profiles(uids)).map((u) => [u.uid, u.totalPoints])); },
    // Friends: a private list under the player's own document; every profile and result comes back through cleanUser / cleanEntry.
    async findUser(name) {
      const n = await F.getDoc(F.doc(db, 'usernames', name));
      if (!n.exists()) return null;
      const u = await F.getDoc(F.doc(db, 'users', id(n.data().uid)));
      return u.exists() ? { ...cleanUser(u.data()), uid: u.id } : null;
    },
    // Usernames that start with `prefix` (a document-id range on the public registry), as profiles.
    async searchUsers(prefix) {
      const q = F.query(F.collection(db, 'usernames'), F.where(F.documentId(), '>=', prefix), F.where(F.documentId(), '<', prefix + '\uf8ff'), F.limit(6));
      return profiles((await F.getDocs(q)).docs.map((d) => id(d.data().uid)));
    },
    async friends() { return profiles((await F.getDocs(F.collection(db, 'users', uid, 'friends'))).docs.map((d) => d.id)); },
    // Requests wait in users/{to}/requests/{from} until the receiver accepts (both friend entries are written in one batch) or declines.
    async requests() {
      const list = (await F.getDocs(F.collection(db, 'users', uid, 'requests'))).docs.map((d) => ({ uid: d.id, username: name(d.data().username), avatar: int(d.data().avatar, 0, 8), at: num(d.data().at, 0, 1e14) }));
      backfillSent(list);
      return list;
    },
    async sendRequest(to) { // `to`: the player being asked (from findUser or searchUsers)
      const ref = F.doc(db, 'users', to.uid, 'requests', uid);
      if ((await F.getDoc(ref)).exists()) throw new Error('pending');
      const t = (await F.getDoc(F.doc(db, 'users', to.uid))).data(); // current name and pet: a leaderboard row can carry an older avatar, which the rules would refuse
      if (!t) throw new Error('missing');
      const at = Date.now(), b = F.writeBatch(db);
      b.set(ref, { username: profile.username, avatar: profile.avatar || 0, at });
      b.set(F.doc(db, 'users', uid, 'sent', to.uid), { username: t.username, avatar: t.avatar, at }); // the sender's own list of who they asked
      await b.commit();
    },
    async sent() {
      return (await F.getDocs(F.collection(db, 'users', uid, 'sent'))).docs.map((d) => ({ uid: d.id, username: name(d.data().username), avatar: int(d.data().avatar, 0, 8), at: num(d.data().at, 0, 1e14) }));
    },
    async acceptRequest(from) {
      const b = F.writeBatch(db), at = Date.now();
      b.set(F.doc(db, 'users', uid, 'friends', from), { at });
      b.set(F.doc(db, 'users', from, 'friends', uid), { at });
      b.delete(F.doc(db, 'users', uid, 'requests', from));
      b.delete(F.doc(db, 'users', from, 'sent', uid));
      await b.commit();
    },
    async declineRequest(from) {
      const b = F.writeBatch(db);
      b.delete(F.doc(db, 'users', uid, 'requests', from));
      b.delete(F.doc(db, 'users', from, 'sent', uid));
      await b.commit();
    },
    async cancelRequest(to) {
      const b = F.writeBatch(db);
      b.delete(F.doc(db, 'users', to, 'requests', uid));
      b.delete(F.doc(db, 'users', uid, 'sent', to));
      await b.commit();
    },
    async removeFriend(fid) {
      const b = F.writeBatch(db);
      b.delete(F.doc(db, 'users', uid, 'friends', fid));
      b.delete(F.doc(db, 'users', fid, 'friends', uid));
      await b.commit();
    },
    async entriesOf(who) {
      const q = F.query(F.collectionGroup(db, 'entries'), F.where('uid', '==', who));
      return (await F.getDocs(q)).docs.map((d) => { const dayId = d.ref.parent.parent.id; return { date: dayId.slice(0, 10), game: dayId.slice(11), ...cleanEntry(d.data()) }; });
    },
    async season() {
      const q = F.query(F.collection(db, 'users'), F.orderBy('totalPoints', 'desc'), F.limit(50));
      return (await F.getDocs(q)).docs.map((d) => cleanUser(d.data()));
    },
    async signOut() { await A.signOut(auth); },
    // Google sign-up: link keeps the uid (and so the profile); signIn returns to an existing player on a fresh browser.
    linked() { return auth.currentUser?.providerData.find((p) => p.providerId === 'google.com')?.email || null; },
    // Popup first. Where a browser blocks it, fall back to a full-page redirect; the result is picked up in init().
    async link() {
      guardInApp();
      const g = new A.GoogleAuthProvider();
      try { await A.linkWithPopup(auth.currentUser, g); } catch (e) {
        if (NO_POPUP.includes(e.code)) return redirect('link', () => A.linkWithRedirect(auth.currentUser, g));
        throw Object.assign(new Error(e.code), { exists: e.code === 'auth/credential-already-in-use' });
      }
    },
    async signIn() {
      guardInApp();
      const g = new A.GoogleAuthProvider();
      let r;
      try { r = await A.signInWithPopup(auth, g); } catch (e) {
        if (NO_POPUP.includes(e.code)) return redirect('in', () => A.signInWithRedirect(auth, g));
        throw e;
      }
      uid = r.user.uid;
      const snap = await F.getDoc(F.doc(db, 'users', uid));
      return (profile = snap.exists() ? snap.data() : null);
    },
    // Own ranked results as local history records: [{ date, game, rec }]
    async history() {
      const q = F.query(F.collectionGroup(db, 'entries'), F.where('uid', '==', uid));
      return (await F.getDocs(q)).docs.map((d) => {
        const e = cleanEntry(d.data()), dayId = d.ref.parent.parent.id;
        return { date: dayId.slice(0, 10), game: dayId.slice(11), rec: { score: e.score, sortKey: e.sortKey, adj: e.adj, stars: e.stars, ms: e.ms, mistakes: e.mistakes, hints: e.hints, level: int(d.data().level, 1, 365, 1), practice: false, ...(e.diff ? { diff: e.diff } : {}) } };
      });
    },
  };
}

export async function createBackend() {
  if (!isConfigured || new URLSearchParams(location.search).has('demo')) return localBackend(); // ?demo forces offline mode
  try { return await firebaseBackend(); } catch (e) { console.warn('Firebase unavailable, using local demo', e); return localBackend(); }
}
export { ls };
