/**
 * ISLAND LAYOUT
 * -----------------------------------------------------------------------
 * Turns a flat list of goals into (x, y) island positions on a 1000x750
 * canvas, centered on the player's starting point at (500, 375).
 *
 * Rules encoded here (from the product brief):
 *  - Goals in the same life category are pulled toward the same angular
 *    "region" of the ocean, so e.g. all career/learning islands cluster.
 *  - Goals that depend on another goal (dependsOn) are pulled toward that
 *    goal's angle and pushed further out in radius — this produces visible
 *    *sequences* (internship -> job -> masters -> startup) instead of a
 *    random scatter, even when the chain crosses categories.
 *  - A small deterministic "jitter" (hashed from the goal id, not Math.random)
 *    keeps the map from looking like a manually placed grid, while staying
 *    stable across re-renders.
 * -----------------------------------------------------------------------
 */

const OCEAN_W = 1000;
const OCEAN_H = 750;
const ORIGIN = { x: OCEAN_W / 2, y: OCEAN_H / 2 };

function hash01(str) {
  // deterministic pseudo-random in [0,1) from a string, no external deps
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h = (h >>> 0) / 4294967295;
  return h;
}

function computeDepths(goals) {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const depth = new Map();
  function depthOf(g, guard = new Set()) {
    if (depth.has(g.id)) return depth.get(g.id);
    if (guard.has(g.id)) return 0; // cycle safety
    guard.add(g.id);
    const deps = (g.dependsOn || []).map((id) => byId.get(id)).filter(Boolean);
    const d = deps.length ? 1 + Math.max(...deps.map((dep) => depthOf(dep, guard))) : 0;
    depth.set(g.id, d);
    return d;
  }
  goals.forEach((g) => depthOf(g));
  return depth;
}

function computeIslandLayout(goals) {
  if (!goals.length) return [];

  const usedCategories = [...new Set(goals.map((g) => g.category))];
  const angleStep = (2 * Math.PI) / Math.max(usedCategories.length, 1);
  const categoryAngle = new Map(usedCategories.map((c, i) => [c, -Math.PI / 2 + i * angleStep]));

  const depth = computeDepths(goals);
  const byId = new Map(goals.map((g) => [g.id, g]));
  const resolvedAngle = new Map();

  function angleOf(g, guard = new Set()) {
    if (resolvedAngle.has(g.id)) return resolvedAngle.get(g.id);
    if (guard.has(g.id)) return categoryAngle.get(g.category);
    guard.add(g.id);
    const own = categoryAngle.get(g.category);
    const deps = (g.dependsOn || []).map((id) => byId.get(id)).filter(Boolean);
    let a = own;
    if (deps.length) {
      const depAngles = deps.map((d) => angleOf(d, guard));
      const avgDep = depAngles.reduce((s, x) => s + x, 0) / depAngles.length;
      // pull 65% toward the chain's angle, keep 35% of its own category pull
      a = own * 0.35 + avgDep * 0.65;
    }
    resolvedAngle.set(g.id, a);
    return a;
  }

  const layout = goals.map((g) => {
    const d = depth.get(g.id);

    // Edit Map mode lets a user drag an island; that saved position always
    // wins over the AI-generated one until they choose "Reset to AI layout".
    if (g.manualPos && typeof g.manualPos.x === "number") {
      return { goal: g, x: g.manualPos.x, y: g.manualPos.y, depth: d, angle: 0, manual: true };
    }

    const a = angleOf(g);
    const jitterA = (hash01(g.id + "a") - 0.5) * 0.5; // +/- ~14 degrees
    const jitterR = hash01(g.id + "r") * 60;
    const radius = 130 + d * 115 + jitterR;
    const finalAngle = a + jitterA;
    let x = ORIGIN.x + Math.cos(finalAngle) * radius;
    let y = ORIGIN.y + Math.sin(finalAngle) * radius * 0.72; // squash vertically, ocean is wider than tall
    x = Math.min(OCEAN_W - 70, Math.max(70, x));
    y = Math.min(OCEAN_H - 70, Math.max(70, y));
    return { goal: g, x, y, depth: d, angle: finalAngle, manual: false };
  });

  return layout;
}
