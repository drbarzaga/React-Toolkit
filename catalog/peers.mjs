// Which libraries of a kit cannot be installed together, from the versions they ask of others (npm's peerDependencies).
// The website and the extension share it: catalog/build-extension.mjs copies it to the extension.

const MINOR = 1e5;
const MAJOR = 1e10;
const NAMES = { react: "React", typescript: "TypeScript", eslint: "ESLint", vite: "Vite", next: "Next.js", tailwindcss: "Tailwind CSS", webpack: "webpack", storybook: "Storybook", vitest: "Vitest" };

/** A range of versions as [from, to) pairs. What it cannot read allows everything: better silent than wrong. */
export function parseRange(range) {
  const all = [[0, Infinity]];
  const spans = String(range).split("||").map((part) => {
    const text = part.trim().replace(/^v?(\S+)\s+-\s+v?(\S+)$/, ">=$1 <=$2").replace(/([\^~<>=])\s+/g, "$1");
    if (!text) return all[0];
    let from = 0;
    let to = Infinity;
    for (const token of text.split(/\s+/)) {
      const m = token.match(/^(\^|~|>=|<=|>|<|=)?v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:[-+].*)?$/);
      if (!m) return all[0];
      const [major, minor, patch] = m.slice(2, 5).map((n) => (n === undefined || /[xX*]/.test(n) ? null : Number(n)));
      if (major === null) continue;
      const low = major * MAJOR + (minor ?? 0) * MINOR + (patch ?? 0);
      const step = minor === null ? MAJOR : patch === null ? MINOR : 1; // what the written part leaves open
      const caret = major > 0 || minor === null ? (major + 1) * MAJOR : minor > 0 || patch === null ? (minor + 1) * MINOR : low + 1;
      const [a, b] = {
        "^": [low, caret],
        "~": [low, minor === null ? low + MAJOR : major * MAJOR + (minor + 1) * MINOR],
        ">=": [low, Infinity],
        ">": [low + step, Infinity],
        "<": [0, low],
        "<=": [0, low + step],
      }[m[1]] ?? [low, low + step];
      from = Math.max(from, a);
      to = Math.min(to, b);
    }
    return [from, to];
  });
  return spans.filter(([a, b]) => a < b).sort((a, b) => a[0] - b[0]);
}

export const overlap = (a, b) => a.some(([a0, a1]) => b.some(([b0, b1]) => Math.max(a0, b0) < Math.min(a1, b1)));

function version(n) {
  const parts = [Math.floor(n / MAJOR), Math.floor((n % MAJOR) / MINOR), n % MINOR];
  while (parts.length > 1 && !parts.at(-1)) parts.pop();
  return parts.join(".");
}

/** "18", "16.8 to 18", "19.2.7 or newer" */
function describe(spans) {
  const from = spans[0][0];
  const to = spans.at(-1)[1];
  if (to === Infinity) return from ? `${version(from)} or newer` : "of any version";
  if (to - from === 1) return version(from);
  const last = to % MAJOR === 0 ? version(to - MAJOR) : to % MINOR === 0 ? version(to - MINOR) : version(to - 1);
  if (!from) return `${last} or older`;
  return Math.floor(from / MAJOR) === Math.floor((to - 1) / MAJOR) ? version(from).split(".").length > last.split(".").length ? version(from) : last : `${version(from)} to ${last}`;
}

const say = ({ who, how, spans }, peer) =>
  how === "project" ? `your project has ${peer} ${describe(spans)}` : how === "installs" ? `the kit installs ${peer} ${describe(spans)}` : `${who} needs ${peer} ${describe(spans)}`;

/**
 * items: [{ name, npm, peers }], with the versions of its own packages among the peers.
 * project: dependencies in the project's package.json, when it is known.
 * latest: the current version of React.
 * clashes: what cannot be installed together. needs: what asks for a React that a project may not have.
 */
export function checkKit(items, { project = {}, latest } = {}) {
  const asked = new Map();
  const ask = (peer, claim) => asked.set(peer, [...(asked.get(peer) ?? []), claim]);
  for (const { name, npm = "", peers = {} } of items) {
    const own = npm.split(" ").map((n) => n.replace(/(.)@.*$/, "$1"));
    for (const [peer, range] of Object.entries(peers)) {
      if (peer === "react-dom") continue; // it goes with React
      ask(peer, { who: name, how: own.includes(peer) ? "installs" : "needs", spans: parseRange(range) });
    }
  }
  // The project goes first: it is what the person cannot change
  for (const [peer, claims] of asked) if (project[peer]) claims.unshift({ how: "project", spans: parseRange(project[peer]) });

  const clashes = [];
  for (const [peer, claims] of [...asked].sort(([a], [b]) => (b === "react") - (a === "react"))) {
    pairs: for (const [i, a] of claims.entries()) {
      for (const b of claims.slice(i + 1)) {
        if (!a.spans.length || !b.spans.length || overlap(a.spans, b.spans)) continue;
        const [first, second] = a.how === "needs" ? [a, b] : [b, a];
        if (first.how !== "needs") continue; // two things that only state a version
        clashes.push(`${say(first, NAMES[peer] ?? peer)}, but ${say(second, NAMES[peer] ?? peer)}.`);
        break pairs;
      }
    }
  }
  const needs = [];
  if (latest && !project.react && !clashes.length) {
    const current = parseRange(latest);
    const before = parseRange(`${Math.floor(current[0][0] / MAJOR) - 1}.999`);
    for (const claim of asked.get("react") ?? []) {
      if (claim.how === "needs" && !(overlap(claim.spans, current) && overlap(claim.spans, before))) needs.push(`${say(claim, "React")}.`);
    }
  }
  return { clashes, needs };
}
