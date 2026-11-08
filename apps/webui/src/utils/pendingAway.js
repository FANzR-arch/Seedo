/*
[INPUT]  ：Away periods the user did not tag in the return popup
[OUTPUT] ：A small persisted queue the 离座 page offers for backfill
[POS]    ：utils — shared by ReturnPopup (popup window) and OfflineActivityTab
[DECISION]：localStorage is shared by every window of the app origin, so the
            standalone popup window can hand a missed period to the main
            window; the `storage` event notifies the other window.
*/
const KEY = "seedo_pending_away";
const EVENT = "seedo_pending_away_changed";
const MAX_ITEMS = 20;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const read = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(list)) return [];
    const cutoff = Date.now() - MAX_AGE_MS;
    return list.filter(
      (p) =>
        p &&
        Number.isFinite(p.start_ts) &&
        Number.isFinite(p.end_ts) &&
        p.end_ts > p.start_ts &&
        p.end_ts >= cutoff,
    );
  } catch {
    return [];
  }
};

const write = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX_ITEMS)));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new CustomEvent(EVENT));
};

export const listPendingAway = () =>
  read().sort((a, b) => b.start_ts - a.start_ts);

export const addPendingAway = (startTs, durationSecs) => {
  const start = Number(startTs);
  const secs = Number(durationSecs);
  if (!Number.isFinite(start) || !Number.isFinite(secs) || secs <= 0) return;
  const end = start + secs * 1000;
  const list = read().filter((p) => p.start_ts !== start);
  list.push({ start_ts: start, end_ts: end });
  write(list);
};

export const removePendingAway = (startTs) => {
  write(read().filter((p) => p.start_ts !== startTs));
};

/** Subscribe to changes from this window and from other windows. */
export const subscribePendingAway = (cb) => {
  const onStorage = (e) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
};
