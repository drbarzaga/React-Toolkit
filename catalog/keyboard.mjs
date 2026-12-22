// Geometry of the 3D keyboard, for the website (at build time) and the extension (in its webview).
// Plain SVG: browsers drop faces when this many boxes share a CSS 3D scene.

/**
 * @param {{ key: number, gap: number, height: number, width: number, tall: number, at: [number, number], left?: number, above?: number, aboveUntil?: number }} options
 * `at` is where the wide key goes. Keys start at `left`. Near rows go on up to `above` over the drawing, until x = `aboveUntil`.
 * @returns {{ matrix: string, shapes: Record<"one" | "two", { top: string, body: string, room: string }>, cells: { x: number, y: number, wide: boolean, far: boolean }[] }}
 */
export function keyboard({ key, gap, height, width, tall, at, left = 0, above = 0, aboveUntil = 0 }) {
  const pitch = key + gap;
  // Tilted 52 degrees back, turned 32 to the left
  const [tilt, turn] = [52, 32].map((d) => (d * Math.PI) / 180);
  const m = [Math.cos(turn), -Math.sin(turn) * Math.cos(tilt), Math.sin(turn), Math.cos(turn) * Math.cos(tilt)];
  const project = (x, y) => [m[0] * x + m[2] * y, m[1] * x + m[3] * y];
  const path = (points) => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}Z`;

  /** Outlines of a key centered on 0,0: its top, its body, and all the room above its base */
  const shape = (wide) => {
    const r = key * 0.18;
    const top = [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].flatMap(([sx, sy, from]) =>
      Array.from({ length: 9 }, (_, i) => {
        const a = ((from + (i * 90) / 8) * Math.PI) / 180;
        return project(sx * (wide / 2 - r) + r * Math.cos(a), sy * (key / 2 - r) + r * Math.sin(a));
      }),
    );
    const xs = top.map((p) => p[0]);
    const [first, last] = [xs.indexOf(Math.max(...xs)), xs.indexOf(Math.min(...xs))];
    const front = last > first ? top.slice(first, last + 1) : [...top.slice(first), ...top.slice(0, last + 1)];
    const base = front.map(([x, y]) => [x, y + height]);
    const [right, end] = [front[0], front[front.length - 1]];
    return { top: path(top), body: path([right, ...base, end]), room: path([[right[0], -400], ...base, [end[0], -400]]) };
  };

  const row0 = 2;
  const col0 = 1;
  const [ox, oy] = project((col0 + 0.5) * pitch, row0 * pitch);
  const margin = key * 0.7;
  const cells = [];
  for (let row = -40; row < 40; row++) {
    for (let col = -40; col < 40; col++) {
      if (row === row0 && col === col0 + 1) continue;
      const wide = row === row0 && col === col0;
      const [px, py] = project((wide ? col + 0.5 : col) * pitch, row * pitch);
      const [x, y] = [px - ox + at[0], py - oy + at[1]];
      const far = row < row0 - 1;
      const high = !far && x < aboveUntil && y > -above;
      if (x > left && x < width + margin && (y > -margin || high) && y < tall + margin) cells.push({ x, y, wide, far });
    }
  }
  return {
    matrix: `matrix(${m.map((n) => n.toFixed(4)).join(" ")} 0 0)`,
    shapes: { one: shape(key), two: shape(key + pitch) },
    cells: cells.sort((a, b) => a.y - b.y),
  };
}
