export function formatAgentDuration(seconds) {
  const minutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}
export function agentDateRange(anchor, range) {
  const start = new Date(anchor);
  start.setHours(0, 0, 0, 0);
  if (range === "week")
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (range === "month") start.setDate(1);
  if (range === "year") start.setMonth(0, 1);
  const end = new Date(start);
  if (range === "week") end.setDate(end.getDate() + 7);
  else if (range === "month") end.setMonth(end.getMonth() + 1);
  else if (range === "year") end.setFullYear(end.getFullYear() + 1);
  else end.setDate(end.getDate() + 1);
  const date = (value) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  return {
    startDate: date(start),
    endDate: date(end),
    startMs: start.getTime(),
    endMs: end.getTime(),
  };
}
