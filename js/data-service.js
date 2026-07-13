/**
 * DATA SERVICE
 * -----------------------------------------------------------------------
 * Every read/write in the app goes through this file. Nothing else touches
 * localStorage directly. That's on purpose: when a real backend exists,
 * only THIS file needs to change — every page (onboarding, map, journal,
 * settings) already calls these functions as async/await, so swapping the
 * body of each function for a `fetch('/api/...')` call is a drop-in
 * replacement with no change to any page's logic.
 *
 * SWAP GUIDE (v2, real backend):
 *   getGoals()        -> GET    /api/goals
 *   saveGoals(goals)   -> PUT    /api/goals
 *   getLogs()          -> GET    /api/logs?since=...
 *   addLog(entry)      -> POST   /api/logs
 *   getBoatState()      -> GET    /api/boat
 *   saveBoatState(s)    -> PUT    /api/boat
 *   getProfile()/saveProfile() -> GET/PUT /api/profile
 * Auth: wrap fetch with an Authorization header once accounts exist;
 * every function signature below stays identical either way.
 * -----------------------------------------------------------------------
 */

const LifeOceanData = (() => {
  const NS = "lifeocean:v1:";
  const KEYS = {
    profile: NS + "profile",
    goals: NS + "goals",
    logs: NS + "logs",
    boat: NS + "boat",
    lastVisit: NS + "lastVisit",
  };

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      console.warn("LifeOceanData: failed to read", key, e);
      return fallback;
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    return value;
  }

  // ---- profile ----
  async function getProfile() {
    return read(KEYS.profile, null);
  }
  async function saveProfile(profile) {
    return write(KEYS.profile, profile);
  }

  // ---- goals / islands ----
  async function getGoals() {
    return read(KEYS.goals, []);
  }
  async function saveGoals(goals) {
    return write(KEYS.goals, goals);
  }
  async function hasCompletedOnboarding() {
    const goals = await getGoals();
    return Array.isArray(goals) && goals.length > 0;
  }

  // ---- activity logs ----
  async function getLogs() {
    return read(KEYS.logs, []);
  }
  async function addLog(entry) {
    const logs = await getLogs();
    const withId = { id: "log_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7), ...entry };
    logs.unshift(withId);
    write(KEYS.logs, logs);
    return withId;
  }
  async function deleteLog(id) {
    const logs = await getLogs();
    const next = logs.filter((l) => l.id !== id);
    write(KEYS.logs, next);
    return next;
  }

  // ---- boat / resources / progression ----
  const DEFAULT_BOAT = {
    tier: 0, // index into BOAT_TIERS in goal-model.js
    coins: 0,
    resources: { food: 70, water: 70, energy: 70, morale: 70, hope: 70 },
    streakDays: 0,
    lastActiveDate: null,
    sinking: false,
  };
  async function getBoatState() {
    return read(KEYS.boat, structuredClone(DEFAULT_BOAT));
  }
  async function saveBoatState(state) {
    return write(KEYS.boat, state);
  }

  // ---- import / export (stand-in for account migration / backend sync) ----
  async function exportAll() {
    return {
      exportedAt: new Date().toISOString(),
      profile: await getProfile(),
      goals: await getGoals(),
      logs: await getLogs(),
      boat: await getBoatState(),
    };
  }
  async function importAll(bundle) {
    if (bundle.profile) write(KEYS.profile, bundle.profile);
    if (bundle.goals) write(KEYS.goals, bundle.goals);
    if (bundle.logs) write(KEYS.logs, bundle.logs);
    if (bundle.boat) write(KEYS.boat, bundle.boat);
    return true;
  }
  async function resetAll() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    return true;
  }

  return {
    getProfile, saveProfile,
    getGoals, saveGoals, hasCompletedOnboarding,
    getLogs, addLog, deleteLog,
    getBoatState, saveBoatState,
    exportAll, importAll, resetAll,
  };
})();
