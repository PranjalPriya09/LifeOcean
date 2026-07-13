# Life Ocean — v3 (real-time 3D world)

You begin alone, in the middle of an endless sea, on a wooden plank. Every
dream you're chasing becomes an island. You never steer the boat — you run
a real, timed focus session, and the AI decides what it means and sails the
boat there for you, in real time, in a real 3D world.

v3 replaces the SVG map from v2 with a full-screen, real-time WebGL ocean
(Three.js): a shader-animated water surface, a third-person chase camera
that follows your actual ship, category-built 3D islands (a career island
looks like a port with cranes; a learning island is a tower with an
observatory dome; a fitness island is a mountain with a snow cap; and so
on), and a boat that physically sails — never teleports — from wherever it
was to wherever the AI now says you're headed. The HTML layer is HUD only:
five small glass chips at the screen corners (minimap, voyage/clock,
resources, compass/weather, AI suggestion) — no cards, no sidebars, no
dashboard panels.

This is still a fully working **static website**: vanilla HTML/CSS/JS, no
build step, no framework, no server. The only external dependency is
Three.js, loaded from a CDN in the browser (not part of the file bundle).

## What changed in v3 (mapped to the "true game world" brief)

- **Full-screen WebGL, not SVG.** `map.html` is now just a `<canvas>` plus
  five HUD chip clusters. All ocean/island/boat rendering happens in
  `js/world3d.js` via Three.js — no flat illustrations, no map metaphor.
- **Shader-animated water.** A custom GLSL vertex shader displaces the
  water mesh with layered sine waves every frame; a fragment shader shades
  deep water, shallow water, and foam based on wave height.
- **Third-person chase camera.** The camera sits behind and above the
  ship, gently lerping to follow it (`js/world3d.js`'s `animate()` loop) —
  never a top-down map view in Ocean mode.
- **A real vessel, not an icon.** `js/ship-builder.js` (shared with the
  Ship's Quarters showcase) builds a procedural hull/masts/sails/flag; in
  the world it rocks, rolls into turns, casts a shadow, and leaves a
  fading circular wake trail emitted from the stern as it sails.
- **The boat never teleports.** `boatState.pos` moves toward
  `boatState.target` at a tier-based speed every frame in `world3d.js`; a
  farther destination takes visibly longer to reach, exactly as specced.
- **Category-distinct islands.** `js/island-builder.js` gives each of the
  8 life categories (career, learning, health, finance, relationships,
  creative, adventure, mind) its own handcrafted low-poly silhouette —
  ports/cranes, an observatory tower, a mountain with a snow peak, a
  trading dock with a spinning coin, a lantern pavilion, a glowing tree,
  a palm-tree cove, and a lighthouse — built entirely from primitives.
- **Weather is dynamic, not a badge.** `World3D.setWeather()` shifts fog
  color/distance, sun and hemisphere light intensity, and toggles an
  actual rain particle system with periodic lightning flashes during a
  "storm" reading; clear/foggy readings adjust fog distance and light
  color instead of showing an icon.
- **The ocean is the HUD.** Minimap (top-left, a small rotating radar
  canvas), clock/voyage/destination (top-center), coins/tier/boat health
  (top-right), compass + weather (bottom-left), and AI suggestion +
  quick-start focus session (bottom-right) — all `.glass-chip` elements,
  intentionally small, translucent, and corner-anchored rather than boxed
  panels.
- **Hierarchy view stays in the same 3D world.** Instead of swapping to a
  flat SVG tree, toggling "Hierarchy" smoothly re-arranges the same 3D
  islands into rows by dependency depth and pulls the camera to a
  top-down overview — no separate flat page.
- **Edit Map mode uses real 3D picking.** Dragging an island raycasts
  against an invisible ground plane; clicking an island (when not in edit
  mode) raycasts against its meshes to open the detail sheet.

## Known scope boundaries (for a future pass, not implemented here)

- **Day/night cycle** is a static "golden hour" atmosphere (matching the
  reference art) rather than a full sunrise → dusk → moonlight → stars
  cycle — the sun position, colors, and star field are ready to animate
  over a longer period if wanted.
- **Distant NPC ships and jumping fish** (mentioned as "environmental
  storytelling" in the brief) aren't in yet — the wake/particle system
  they'd reuse is already in place in `world3d.js`.
- **The Pomodoro timer still lives on its own page** (`journal.html`)
  rather than as a HUD overlay directly on the ocean. The bottom-right HUD
  chip surfaces the AI's current suggestion and a one-tap "Begin focus
  session" link; folding the live timer into the 3D HUD itself is the
  natural next step if you want zero context-switching.
- **Onboarding and Ship's Quarters** keep their glass-panel, form-based
  UI (a goal-creation wizard and a data/backup screen are inherently
  read-and-type tasks) — only the ocean/voyage screen needed to become a
  3D world for the "would this look natural in Sea of Thieves" test to
  apply, since neither of those screens is part of the explorable world.

You begin alone, in the middle of an endless sea, on a wooden plank. Every
dream you're chasing becomes an island. You never steer the boat — you run
a real, timed focus session, and the AI decides what it means and moves the
boat for you.

v2 turns v1's dashboard into a full-bleed, cinematic world: the ocean *is*
the homepage, the UI lives in floating glass overlays instead of sidebars,
islands can be dragged into place, there's a dependency Hierarchy View, the
old manual log became a Pomodoro focus timer, and boat progression is a
rotating 3D ship (Three.js, procedurally built — no external model file)
with stats orbiting around it instead of a card list.

This is still a fully working **static website**: vanilla HTML/CSS/JS, no
build step, no framework. The only external dependency is Three.js, loaded
from a CDN, used solely for the rotating ship on the Ship's Quarters page.

## Run it

Any static file server works. From this folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/index.html
```

Opening `index.html` directly by double-clicking also works in most browsers,
though a local server is more reliable (some browsers restrict `fetch`/module
behavior on `file://`).

## File structure

```
lifeocean/
├── index.html            Router — sends first-time visitors to onboarding,
│                         everyone else straight into map.html
├── onboarding.html         Chart your Life Map (only ever seen once, unless
│                         reopened from Settings)
├── map.html               The Voyage — full-bleed ocean, the real homepage
├── journal.html            Focus session — the Pomodoro timer
├── settings.html            Ship's Quarters — rotating 3D ship + progression
├── css/
│   ├── tokens.css           Design tokens (color, type, spacing, motion)
│   ├── base.css             Reset, typography
│   ├── components.css        Buttons, panels, forms, badges, modal, toast
│   ├── ocean.css            Resource bars, legend, tooltip, boat badge
│   └── world.css             v2: game-chrome nav, overlay HUD, atmosphere
│                           (clouds/birds/particles), edit-map mode, the
│                           Pomodoro timer ring, and the boat-orbit layout
├── js/
│   ├── utils.js             DOM helpers, toast, date formatting
│   ├── data-service.js        Storage abstraction (see "Swapping in a real backend")
│   ├── goal-model.js          Categories, boat tiers, activity types, Goal shape
│   ├── island-layout.js       Goals + dependencies → island coordinates (now also
│   │                       honors a manual drag-to-edit override per goal)
│   ├── ai-engine.js           The rule-based "AI": trajectory, weather, survival,
│   │                       insights, and effort inference (replaces the old
│   │                       manual intensity slider)
│   ├── ocean-render.js        Pure functions: state in, SVG string out — both the
│   │                       Ocean View and the Hierarchy View
│   ├── ship-3d.js            Procedural low-poly 3D ship (Three.js), scales/colors
│   │                       with boat tier, no external model file
│   ├── onboarding.js          onboarding.html logic
│   ├── map.js                 map.html logic — HUD, view toggle, edit mode, drag
│   ├── journal.js             journal.html logic — the Pomodoro timer
│   └── settings.js            settings.html logic — orbit panels + 3D ship mount
└── README.md (this file)
```

Nothing outside `data-service.js` touches `localStorage` directly — every
page calls `LifeOceanData.getGoals()`, `.addLog()`, etc. That's the seam
where a real backend plugs in later without touching any page's logic.

## What changed in v2 (mapped to the redesign brief)

- **Homepage is the ocean.** `map.html` is now the real landing page (the
  nav logo, and the router at `index.html`, both point here). It's a
  full-bleed `world-stage`: SVG water/islands/boat, plus CSS-driven parallax
  clouds, drifting birds, and rising foam particles layered on top.
- **Onboarding runs once.** `index.html` is a two-line router: if
  `LifeOceanData.hasCompletedOnboarding()` is true it replaces straight to
  `map.html`; otherwise to `onboarding.html`. The only way back into
  onboarding afterward is "Edit Life Map" or "Rebuild My Ocean" in Settings.
- **Edit Map Mode.** A toggle on the map turns islands into drag targets
  (pointer events + SVG coordinate math in `map.js`); a dragged island's
  position is saved as `goal.manualPos` and takes priority over the AI
  layout until "Reset to AI layout" is used.
- **Hierarchy View.** A second view mode (`OceanRender.buildHierarchySVG`)
  lays the same islands out as a dependency tree by depth, with connector
  lines — Timeline and Analytics are visible but disabled ("coming soon")
  per the brief.
- **"Legend" → "Horizon Report".** Same swatches, reframed as an in-world
  weather/conditions readout instead of a chart legend, and moved into a
  glass HUD overlay docked to the ocean instead of a sidebar.
- **Sidebars → overlay HUD.** Vessel status, Horizon Report, current
  trajectory, and AI insights are now `.hud` glass panels absolutely
  positioned over the ocean (`css/world.css`), not a three-column grid.
- **Ship's Log → Pomodoro.** `journal.html` is now a focus-session flow:
  name the activity, pick the island, pick a duration, start the ring
  timer. On completion the session auto-logs with start/end time, duration,
  and completion status. The old manual "intensity" slider is gone —
  `AIEngine.inferEffort()` derives it from duration, completion, and
  interruption count instead.
- **Boat progression is ship-centered.** `settings.html` puts a rotating
  procedural 3D ship (`ship-3d.js`, Three.js primitives — no external
  model asset) at the center, with upgrade path, stats, resources/coins,
  and achievements as panels positioned around it instead of a card list.

## How the "AI" actually works right now (`ai-engine.js`)

This is intentionally a transparent, rule-based engine rather than a hosted
LLM call, so it's free to run, instant, and fully explainable:

- **Trajectory**: each log entry is tagged with the goal(s) it relates to. A
  log's influence on a goal's score decays exponentially (half-life ~5 days),
  weighted by the intensity you logged. Whichever open goal has the highest
  recent score is what the boat is sailing toward. The margin between the
  top two goals becomes the AI's stated *confidence* — a tight race is
  reported as low confidence rather than a false-certain answer.
- **Weather**: derived from how many distinct days you logged something in
  the last week, how intense the last 3 days were, and how spread out your
  activity is across categories (calm / storm / fog / strong current /
  whirlpool).
- **Survival resources** (food/water/energy/morale/hope): walked day-by-day
  over the last 21 days from your log history — active days replenish the
  resource tied to that activity type, inactive days drain it, and the drain
  accelerates once you've been idle longer than your current boat's
  "capacity" (idle-day tolerance).
- **Insights**: every sentence shown in "why the boat is moving this way" is
  generated from a concrete number above it — nothing is invented text.

Each function has a `v2 seam` comment marking exactly where a real model
could replace the rule (e.g. embeddings-based goal similarity instead of
exact tag matching, or an LLM call that reads the same `goals`/`logs` and
returns the same shape).

## Swapping in a real backend later

Everything in `data-service.js` is `async` and already shaped like API
calls. The swap guide is written directly in that file's header comment:

| Function | Today | Later |
|---|---|---|
| `getGoals()` | `localStorage` read | `GET /api/goals` |
| `saveGoals(goals)` | `localStorage` write | `PUT /api/goals` |
| `getLogs()` / `addLog()` | `localStorage` | `GET/POST /api/logs` |
| `getBoatState()` / `saveBoatState()` | `localStorage` | `GET/PUT /api/boat` |

No page code needs to change — they already `await` these calls.

## What's deliberately out of scope for v1

The original product brief describes a much bigger system (calendar/GitHub/
wearable integrations, multiplayer fleets, a hosted ML pipeline with vector
embeddings, millions-of-users cloud infrastructure). Building a static
website first, you asked for browser storage now and a rule-based engine —
so those are **not** in this codebase yet. Rough shape for later:

- **Backend**: small REST/GraphQL API (e.g. Node/Postgres or Supabase),
  one table each for `users`, `goals`, `logs`, `boat_state`; auth via
  standard session/JWT.
- **Real AI pipeline**: replace tag-matching with text embeddings (e.g. one
  embedding per goal + per log note) so a log can influence semantically
  related goals it wasn't explicitly tagged with; a vector DB (pgvector/
  Pinecone) for "which islands are near each other" clustering instead of
  the current category-angle heuristic.
- **Integrations**: calendar, GitHub, Notion, Todoist, Google Tasks, Apple
  Health/wearables as OAuth-connected log sources, feeding the same
  `addLog()` shape this app already uses.
- **Multiplayer**: friend fleets, shared expeditions, accountability crews —
  additive social layer, never competitive/leaderboard-driven, per the
  brief's explicit "not competitive" instruction.

## Honest critique (as requested in the brief)

**What's genuinely strong:** the core mechanic — you can't lie to yourself
about which dream you're pursuing, because the boat only moves based on
logged reality — is a real, defensible hook that no habit tracker has. The
"recovery not failure" sinking mechanic (climb onto a basic raft, keep
going) is the right emotional design for a wellbeing product; a harsher
punishment mechanic would make people quit rather than return.

**Where the original concept needs to change before launch:**
- **Manual tagging is the weak point.** Requiring the user to pick which
  goal(s) each log relates to is real friction, and it's the one part of
  "you never steer the boat" that quietly reintroduces steering — a user
  can nudge trajectory by choosing what to tag. A real v2 needs enough NLP
  that a log's *text* is enough, tagging becomes optional confirmation, not
  the primary mechanism.
- **The ocean metaphor can fight the goal system at scale.** Past ~15-20
  goals, an infinite ocean of islands risks looking like clutter rather than
  a map of a life. Worth testing an "atlas" zoom-out view (regions/continents
  instead of every single island) once someone has been using it for months.
- **Streaks and coins are classic gamification and can quietly become
  pay-to-win-adjacent or anxiety-inducing if over-emphasized.** Keep boat
  cosmetics and upgrades tied to real reflection milestones, not daily
  streak pressure — the brief already says "not stressful," and the coin
  mechanic as specced risks undermining that if it's the main visible number.
- **Missing from the original brief, worth adding:** an explicit "I'm
  between islands right now, and that's okay" state for genuine rest
  periods (recovering from burnout, a planned sabbatical) so fog/storm
  weather doesn't read as failure during an intentionally quiet season.
  A user-declared "at anchor" mode would let the survival mechanics pause
  without the sinking/recovery loop kicking in.
- **Monetization risk:** "AI coach" and "advanced forecasting" as paywalled
  tiers are fine, but forecasting/arrival-estimate features are exactly the
  kind of number people will over-trust; any paid forecasting feature needs
  very visible uncertainty framing (this app's estimates already say
  "at current pace" rather than a bare date, intentionally).

**One feature that could make this category-defining rather than "just
another productivity app":** a periodic, automatically-generated "chapter
recap" — a short, AI-written page (think: a single beautifully typeset
page, not a dashboard) summarizing a season of someone's life through the
lens of the ocean: which weather they sailed through, which island they
reached, what almost sank them and how they recovered. Not a stats export —
a piece of writing about their own life, illustrated by their own map. That
crosses from "tool" into something people would actually want to keep and
reread, which is the Duolingo/Animal-Crossing-level emotional hook the
brief is reaching for.
