# Life Ocean — v3 (real-time 3D world)

You begin alone, in the middle of an endless sea, on a wooden plank. Every
dream you're chasing becomes an island. You never steer the boat — you run
a real, timed focus session, and the AI decides what it means and sails the
boat there for you, in real time, in a real 3D world.

This is still a fully working **static website**: vanilla HTML/CSS/JS, no
build step, no framework, no server. The only external dependency is
Three.js, loaded from a CDN in the browser (not part of the file bundle).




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



## design brief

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
