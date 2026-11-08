/*
[INPUT]  ：State commands (setLoading, setSuccess, setError, cancel)
[OUTPUT] ：Global State Store for AI Generation Status
[POS]    ：App Global Context
[DECISION]：Using a simple pub-sub pattern to decouple the AI request lifecycle from React component lifecycles, enabling "Silent Background Generation" without Redux or Zustand.
            Each generation gets a token so a cancelled / superseded request can never
            overwrite a newer state, and the delayed success-clear never wipes a newer status.
*/
let tasks = {}; // { 'YYYY-MM-DD': 'loading' | 'success' | 'error:msg' }
let listeners = new Set();
const tokens = {}; // key -> latest request token
const clearTimers = {}; // key -> timeout id

const emit = () => listeners.forEach((l) => l());

const cancelClearTimer = (key) => {
  if (clearTimers[key]) {
    clearTimeout(clearTimers[key]);
    delete clearTimers[key];
  }
};

// A token is "stale" only when one was supplied and a newer request exists.
const isStale = (key, token) => token !== undefined && tokens[key] !== token;

export const aiStore = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  getSnapshot() {
    return tasks;
  },

  isLoading(key) {
    return tasks[key] === "loading";
  },

  /** Is `token` still the active request for `key`? */
  isCurrent(key, token) {
    return tokens[key] === token;
  },

  // Commands
  /** Marks key as loading and returns a token identifying this request. */
  setLoading(key) {
    cancelClearTimer(key);
    const token = (tokens[key] || 0) + 1;
    tokens[key] = token;
    tasks = { ...tasks, [key]: "loading" };
    emit();
    return token;
  },

  setSuccess(key, token) {
    if (isStale(key, token)) return;
    cancelClearTimer(key);
    tasks = { ...tasks, [key]: "success" };
    emit();
    // Also dispatch a global event for Toast notifications
    window.dispatchEvent(
      new CustomEvent("ai_generation_complete", { detail: { key } }),
    );

    // Auto clear success status after 5 seconds so it doesn't pollute ongoing state.
    // Only clear if nothing newer (e.g. a regenerate) has happened meanwhile.
    clearTimers[key] = setTimeout(() => {
      delete clearTimers[key];
      if (tasks[key] === "success") aiStore.clearStatus(key);
    }, 5000);
  },

  setError(key, msg, token) {
    if (isStale(key, token)) return;
    cancelClearTimer(key);
    tasks = { ...tasks, [key]: `error:${msg}` };
    emit();
    window.dispatchEvent(
      new CustomEvent("ai_generation_error", { detail: { key, error: msg } }),
    );
  },

  /** Abandon the in-flight request for key; its late result will be ignored. */
  cancel(key) {
    tokens[key] = (tokens[key] || 0) + 1;
    aiStore.clearStatus(key);
  },

  clearStatus(key) {
    cancelClearTimer(key);
    if (!(key in tasks)) return;
    const newTasks = { ...tasks };
    delete newTasks[key];
    tasks = newTasks;
    emit();
  },
};
