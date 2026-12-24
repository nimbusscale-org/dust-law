export function formatPoints(points: number): string {
  return `${String(points)} ${points === 1 ? "point" : "points"}`;
}
