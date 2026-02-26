/*
[INPUT]  ：State commands (setLoading, setSuccess, setError)
[OUTPUT] ：Global State Store for AI Generation Status
[POS]    ：App Global Context
[DECISION]：Using a simple pub-sub pattern to decouple the AI request lifecycle from React component lifecycles, enabling "Silent Background Generation" without Redux or Zustand.
*/
let tasks = {}; // { 'YYYY-MM-DD': 'loading' | 'success' | 'error:msg' }
let listeners = new Set();

export const aiStore = {
    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },

    getSnapshot() {
        return tasks;
    },

    // Commands
    setLoading(key) {
        tasks = { ...tasks, [key]: "loading" };
        listeners.forEach(l => l());
    },

    setSuccess(key) {
        tasks = { ...tasks, [key]: "success" };
        listeners.forEach(l => l());
        // Also dispatch a global event for Toast notifications
        window.dispatchEvent(new CustomEvent("ai_generation_complete", { detail: { key } }));

        // Auto clear success status after 5 seconds so it doesn't pollute ongoing state
        setTimeout(() => {
            aiStore.clearStatus(key);
        }, 5000);
    },

    setError(key, msg) {
        tasks = { ...tasks, [key]: `error:${msg}` };
        listeners.forEach(l => l());
        window.dispatchEvent(new CustomEvent("ai_generation_error", { detail: { key, error: msg } }));
    },

    clearStatus(key) {
        const newTasks = { ...tasks };
        delete newTasks[key];
        tasks = newTasks;
        listeners.forEach(l => l());
    }
};
