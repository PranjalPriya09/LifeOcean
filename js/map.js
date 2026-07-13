(() => {
  let goals = [], logs = [], boat = null;
  let layoutByGoalId = new Map();
  let layoutList = [];
  let trajectory = null, weather = null, survival = null;
  let currentView = "ocean";
  let editMode = false;

  const WEATHER_ICON = { calm: "☀️", storm: "⛈️", fog: "🌫️", current: "🌊", whirlpool: "🌀" };

  // ---------------- HUD: clock ----------------
  function tickClock() {
    const d = new Date();
    $("#hud-clock").textContent = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  // ---------------- HUD: minimap + compass (polled from World3D) ----------------
  function drawMinimap() {
    const canvas = $("#minimap-canvas");
    const ctx = canvas.getContext("2d");
    const snap = World3D.getSnapshot();
    ctx.clearRect(0, 0, 120, 120);
    ctx.fillStyle = "rgba(11,42,69,0.55)";
    ctx.beginPath(); ctx.arc(60, 60, 58, 0, Math.PI * 2); ctx.fill();
    if (!snap) return;

    const range = 30; // world units shown edge-to-edge
    const toMap = (wx, wz) => {
      const dx = wx - snap.x, dz = wz - snap.z;
      // rotate so "up" on the minimap is the boat's heading (classic game minimap)
      const cos = Math.cos(-snap.heading), sin = Math.sin(-snap.heading);
      const rx = dx * cos - dz * sin, rz = dx * sin + dz * cos;
      return { x: 60 + (rx / range) * 55, y: 60 + (rz / range) * 55 };
    };

    layoutList.forEach((item) => {
      const wx = (item.x - 500) * 0.055, wz = (item.y - 375) * 0.055;
      const p = toMap(wx, wz);
      if (p.x < 0 || p.x > 120 || p.y < 0 || p.y > 120) return;
      ctx.fillStyle = trajectory && trajectory.goal.id === item.goal.id ? "#FF6F51" : item.goal.reached ? "#7FD6A6" : "#DFF3F0";
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    });

    // boat marker, always centered, pointing "up"
    ctx.fillStyle = "#FF6F51";
    ctx.beginPath();
    ctx.moveTo(60, 52); ctx.lineTo(65, 66); ctx.lineTo(60, 62); ctx.lineTo(55, 66);
    ctx.closePath(); ctx.fill();
  }

  function drawCompass() {
    const snap = World3D.getSnapshot();
    if (!snap) return;
    const deg = (-snap.heading * 180) / Math.PI;
    $("#compass-needle").style.transform = `rotate(${deg}deg)`;
  }

  // ---------------- HUD: text panels ----------------
  function renderHUD() {
    const tierIndex = tierForCoins(boat.coins);
    const tier = BOAT_TIERS[tierIndex];

    $("#hud-coins").textContent = boat.coins;
    $("#hud-tier").textContent = tier.name;
    const avgHealth = Math.round(Object.values(survival.resources).reduce((a, b) => a + b, 0) / 5);
    $("#hud-health-bar").style.width = avgHealth + "%";

    $("#hud-weather").textContent = `${WEATHER_ICON[weather.id] || "🌊"} ${weather.label}`;

    if (trajectory && trajectory.goal) {
      $("#hud-voyage-title").textContent = `${categoryById(trajectory.goal.category).icon} ${trajectory.goal.title}`;
      const targetLayout = layoutList.find((l) => l.goal.id === trajectory.goal.id);
      const eta = AIEngine.estimateArrival(trajectory, targetLayout?.depth || 0);
      $("#hud-voyage-sub").textContent = eta ? `~${eta} day${eta === 1 ? "" : "s"} out, ${Math.round(trajectory.confidence * 100)}% confidence` : "Just getting underway";
    } else {
      $("#hud-voyage-title").textContent = goals.every((g) => g.reached) ? "All islands reached 🎉" : "No clear trajectory yet";
      $("#hud-voyage-sub").textContent = "";
    }

    const insights = AIEngine.generateInsights(goals, logs, trajectory, weather, survival);
    $("#hud-insight").textContent = insights[0] || "Start a focus session to set the boat moving.";

    if (survival.sinking) {
      showToast("⚠️ The boat has taken on water from inactivity — start a session today to bail it out.", 4200);
    }
  }

  // ---------------- island modal ----------------
  function openIslandModal(goalId) {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return;
    const cat = categoryById(goal.category);
    const scores = AIEngine.goalScores(goals, logs);
    const s = scores.get(goal.id) || { total: 0 };
    const depNames = (goal.dependsOn || []).map((id) => goals.find((g) => g.id === id)?.title).filter(Boolean);
    const relatedLogs = logs.filter((l) => (l.goalIds || []).includes(goal.id)).slice(0, 5);

    $("#island-modal-title").textContent = `${cat.icon} ${goal.title}`;
    $("#island-modal-body").innerHTML = `
      <p class="caption" style="margin-top:0;">${cat.label}${goal.targetDate ? " · target " + goal.targetDate : ""}</p>
      ${goal.notes ? `<p>${goal.notes.replace(/</g, "&lt;")}</p>` : ""}
      ${depNames.length ? `<p class="caption">Depends on: ${depNames.join(", ")}</p>` : ""}
      <div class="row" style="margin:var(--sp-3) 0;">
        <span class="badge ${goal.reached ? "badge-good" : ""}">${goal.reached ? "Reached" : "In progress"}</span>
        <span class="badge">Momentum score: ${s.total.toFixed(1)}</span>
      </div>
      <h4 style="margin-bottom:var(--sp-2);">Recent focus sessions logged toward this island</h4>
      ${relatedLogs.length
        ? `<div class="stack" style="gap:var(--sp-2);">${relatedLogs
            .map((l) => `<div class="card" style="padding:var(--sp-3);"><strong>${(l.activityName || l.type || "Session").toString().replace(/</g, "&lt;")}</strong> · <span class="caption">${formatRelativeDate(l.date)} · ${l.actualDurationMin || 25}min</span></div>`)
            .join("")}</div>`
        : `<p class="caption">Nothing logged toward this island yet. <a href="journal.html">Start a session →</a></p>`}
      ${!goal.reached ? `<button class="btn btn-primary btn-block" id="btn-mark-reached" style="margin-top:var(--sp-5);">Mark island reached 🎉</button>` : ""}
    `;
    if (!goal.reached) {
      $("#btn-mark-reached").addEventListener("click", async () => {
        goal.reached = true;
        goal.reachedAt = new Date().toISOString();
        await LifeOceanData.saveGoals(goals);
        const depth = layoutList.find((l) => l.goal.id === goal.id)?.depth || 0;
        const coinsAwarded = 40 + depth * 15;
        boat.coins += coinsAwarded;
        await LifeOceanData.saveBoatState(boat);
        showToast(`🏝️ ${goal.title} reached! +${coinsAwarded} coins`);
        closeModal();
        recompute();
      });
    }
  }
  function closeModal() { $("#island-modal-backdrop").hidden = true; }

  // ---------------- recompute AI state and push to World3D ----------------
  async function recompute() {
    const tierIndex = tierForCoins(boat.coins);
    const tier = BOAT_TIERS[tierIndex];

    trajectory = AIEngine.currentTrajectory(goals, logs);
    weather = AIEngine.currentWeather(logs);
    survival = AIEngine.computeSurvival(logs, tier);
    layoutList = computeIslandLayout(goals);
    layoutByGoalId = new Map(layoutList.map((l) => [l.goal.id, { x: l.x, y: l.y }]));

    boat.resources = survival.resources;
    boat.sinking = survival.sinking;
    boat.streakDays = survival.streakDays;
    await LifeOceanData.saveBoatState(boat);

    World3D.syncIslands(goals, layoutByGoalId);
    World3D.setBoatTier(tierIndex);
    World3D.setWeather(weather.id);
    World3D.setTarget(trajectory ? trajectory.goal.id : null);

    renderHUD();
  }

  // ---------------- view toggle ----------------
  function setView(view) {
    currentView = view;
    $("#tab-ocean").setAttribute("aria-selected", view === "ocean");
    $("#tab-hierarchy").setAttribute("aria-selected", view === "hierarchy");
    World3D.setView(view);
    document.querySelectorAll(".hud-zone.tc, .hud-zone.bl, .hud-zone.br").forEach((z) => {
      z.style.display = view === "ocean" ? "" : "none";
    });
  }
  $("#tab-ocean").addEventListener("click", () => setView("ocean"));
  $("#tab-hierarchy").addEventListener("click", () => setView("hierarchy"));

  // ---------------- edit mode ----------------
  function setEditMode(on) {
    editMode = on;
    $("#world-canvas").classList.toggle("edit-mode", on);
    $("#edit-badge").hidden = !on;
    $("#edit-controls").hidden = !on;
    $("#btn-edit-map").hidden = on;
    World3D.setEditMode(on);
  }
  $("#btn-edit-map").addEventListener("click", () => setEditMode(true));
  $("#btn-exit-edit").addEventListener("click", () => setEditMode(false));
  $("#btn-save-layout").addEventListener("click", async () => {
    await LifeOceanData.saveGoals(goals);
    showToast("Layout saved.");
  });
  $("#btn-reset-layout").addEventListener("click", async () => {
    goals.forEach((g) => delete g.manualPos);
    await LifeOceanData.saveGoals(goals);
    showToast("Reset to the AI-generated layout.");
    recompute();
  });

  // ---------------- misc chrome ----------------
  $("#island-modal-close").addEventListener("click", closeModal);
  $("#island-modal-backdrop").addEventListener("click", (e) => { if (e.target.id === "island-modal-backdrop") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  (async () => {
    const ok = await requireOnboarding();
    if (!ok) return;
    goals = await LifeOceanData.getGoals();
    logs = await LifeOceanData.getLogs();
    boat = await LifeOceanData.getBoatState();

    const canvas = $("#world-canvas");
    World3D.init(canvas);
    World3D.setCallbacks({
      onClick: (goalId) => { openIslandModal(goalId); $("#island-modal-backdrop").hidden = false; },
      onDrag: async (goalId, goalXY) => {
        const goal = goals.find((g) => g.id === goalId);
        if (goal) { goal.manualPos = goalXY; await LifeOceanData.saveGoals(goals); }
      },
    });

    await recompute();

    tickClock();
    setInterval(tickClock, 1000 * 30);
    setInterval(() => { drawMinimap(); drawCompass(); }, 100);
    setInterval(recompute, 60 * 1000); // keep survival/weather/trajectory fresh during a long session
  })();
})();
