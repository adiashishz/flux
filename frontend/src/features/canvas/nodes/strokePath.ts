/** A smooth SVG path through freehand points: quadratic curves through the midpoints between samples. */
export function strokePath(points: [number, number][]): string {
  if (points.length === 0) return ""
  const [first] = points
  if (points.length === 1) return `M${first[0]} ${first[1]}l0.01 0`
  if (points.length === 2) return `M${first[0]} ${first[1]}L${points[1][0]} ${points[1][1]}`
  let d = `M${first[0]} ${first[1]}`
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]
    const [nx, ny] = points[i + 1]
    d += `Q${x} ${y} ${round((x + nx) / 2)} ${round((y + ny) / 2)}`
  }
  const last = points[points.length - 1]
  return `${d}L${last[0]} ${last[1]}`
}

const round = (n: number) => Math.round(n * 10) / 10

/** Drops samples closer than `min` to the previous kept one, so long strokes stay small. */
export function simplify(points: [number, number][], min = 2): [number, number][] {
  const kept: [number, number][] = []
  for (const point of points) {
    const prev = kept[kept.length - 1]
    if (!prev || Math.hypot(point[0] - prev[0], point[1] - prev[1]) >= min) kept.push(point)
  }
  const last = points[points.length - 1]
  if (last && kept[kept.length - 1] !== last) kept.push(last)
  return kept
}
