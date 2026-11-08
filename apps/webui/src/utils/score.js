// Shared pure score calculation, kept independent of browser and AI providers.
export function computeLocalScore(categories, weights = {}) {
  let weightedSum = 0;
  let totalSec = 0;
  Object.entries(categories || {}).forEach(([category, seconds]) => {
    const raw = Number(weights[category]);
    const weight = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
    weightedSum += seconds * weight;
    totalSec += seconds;
  });
  const average = totalSec > 0 ? weightedSum / totalSec : 0;
  return Math.max(0, Math.min(100, Math.round(((average + 1) / 2) * 100)));
}
export function computeLocalKeywords(
  stats,
  categoryNames = Object.keys(stats.categories || {}),
) {
  return [
    ...(stats.stats || []).slice(0, 3).map((app) => app.process_name),
    [...categoryNames].sort(
      (a, b) => (stats.categories[b] || 0) - (stats.categories[a] || 0),
    )[0],
  ]
    .filter(Boolean)
    .join(", ");
}
