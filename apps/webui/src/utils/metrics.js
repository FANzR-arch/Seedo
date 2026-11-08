/*
[INPUT]  ：Stats payload from the backend ({ total, categories, stats })
[OUTPUT] ：Metric definitions shared by every view
[POS]    ：utils — single definition of "focus" and "app count"
[DECISION]：`total` is all tracked time including offline records (rest,
            meals, meetings away from the PC). "Focus" is computer time only,
            so more breaks never increase it.
*/
export const OFFLINE_CATEGORY = "Offline";
export const OFFLINE_PROCESS = "Offline Activity";

export const offlineSeconds = (stats) =>
  Number(stats?.categories?.[OFFLINE_CATEGORY]) || 0;

export const focusSeconds = (stats) =>
  Math.max(0, (Number(stats?.total) || 0) - offlineSeconds(stats));

export const isOfflineItem = (item) =>
  item?.category === OFFLINE_CATEGORY || item?.process_name === OFFLINE_PROCESS;
