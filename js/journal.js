(() => {
  let goals = [];
  let logs = [];
  let selectedMinutes = 25;

  // ---- session runtime state ----
  let session = null; // { activityName, type, islandId, notes, totalSeconds, remaining, interruptions, startedAt, paused, timerId }

  const CIRCUMFERENCE = 2 * Math.PI * 52;

  function renderTypeOptions() {
    $("#s-type").innerHTML = ACTIVITY_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join("");
  }

  function renderIslandOptions() {
    const sel = $("#s-island");
    const active = goals.filter((g) => !g.reached);
    if (!active.length) {
      sel.innerHTML = `<option value="">No open islands — add one in Settings</option>`;
      $("#btn-begin-session").disabled = true;
      return;
    }
    sel.innerHTML = active.map((g) => `<option value="${g.id}">${categoryById(g.category).icon} ${g.title}</option>`).join("");
  }

  function renderDurationChips() {
    const durations = [15, 25, 45, 50, 90];
    const wrap = $("#duration-chips");
    wrap.innerHTML = "";
    durations.forEach((min) => {
      const chip = el("div", {
        class: "chip" + (min === selectedMinutes ? " selected" : ""),
        role: "radio", "aria-checked": min === selectedMinutes, tabindex: "0",
        onclick: () => { selectedMinutes = min; renderDurationChips(); },
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectedMinutes = min; renderDurationChips(); } },
      }, `${min} min`);
      wrap.appendChild(chip);
    });
  }

  function renderEntries() {
    const host = $("#entries");
    host.innerHTML = "";
    $("#entry-count").textContent = `${logs.length} session${logs.length === 1 ? "" : "s"}`;
    if (!logs.length) {
      host.appendChild(el("div", { class: "empty" }, [
        el("h3", {}, "No sessions yet"),
        el("p", {}, "Start your first focus session above — the boat is waiting."),
      ]));
      return;
    }
    logs.slice(0, 40).forEach((log) => {
      const island = goals.find((g) => (log.goalIds || [])[0] === g.id);
      const statusBadge = log.completionStatus === "completed" ? "badge-good" : log.completionStatus === "abandoned" ? "badge-danger" : "";
      host.appendChild(el("div", { class: "card row-between" }, [
        el("div", {}, [
          el("div", { class: "row", style: "margin-bottom:4px;" }, [
            el("strong", {}, log.activityName || "Session"),
            el("span", { class: `badge ${statusBadge}` }, log.completionStatus || "completed"),
            el("span", { class: "caption" }, formatRelativeDate(log.date)),
          ]),
          el("p", { class: "caption", style: "margin:0 0 4px;" }, `${island ? "→ " + island.title + " · " : ""}${log.actualDurationMin} min · ${log.startTime || ""}–${log.endTime || ""}${log.interruptions ? ` · ${log.interruptions} interruption${log.interruptions === 1 ? "" : "s"}` : ""}`),
          log.notes ? el("p", { style: "margin:0;" }, log.notes) : null,
        ]),
        el("button", { class: "btn btn-ghost btn-sm", "aria-label": "Delete entry", onclick: () => removeEntry(log.id) }, "✕"),
      ]));
    });
  }

  async function removeEntry(id) {
    logs = await LifeOceanData.deleteLog(id);
    renderEntries();
  }

  // ---------------- timer ----------------
  function fmt(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = 660;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 1.2);
    } catch (e) { /* audio not available — silently skip */ }
  }

  function updateTimerUI() {
    $("#timer-time").textContent = fmt(session.remaining);
    const pct = session.remaining / session.totalSeconds;
    $("#timer-progress").setAttribute("stroke-dashoffset", (CIRCUMFERENCE * (1 - pct)).toFixed(1));
    $("#timer-status").textContent = session.paused ? "Paused — becalmed" : "Sailing…";
    $("#interruption-note").textContent = session.interruptions
      ? `${session.interruptions} interruption${session.interruptions === 1 ? "" : "s"} so far`
      : "";
  }

  function startSession({ activityName, type, islandId, notes, minutes }) {
    const island = goals.find((g) => g.id === islandId);
    session = {
      activityName, type, islandId, notes,
      totalSeconds: minutes * 60,
      remaining: minutes * 60,
      interruptions: 0,
      startedAt: new Date(),
      paused: false,
    };
    $("#setup-view").hidden = true;
    $("#timer-view").hidden = false;
    $("#timer-island-label").textContent = island ? `Sailing toward ${island.title}` : "Free session";
    $("#timer-activity-name").textContent = activityName;
    $("#btn-pause").textContent = "⏸ Pause";
    updateTimerUI();

    session.timerId = setInterval(() => {
      if (session.paused) return;
      session.remaining -= 1;
      if (session.remaining <= 0) {
        session.remaining = 0;
        updateTimerUI();
        completeSession();
        return;
      }
      updateTimerUI();
    }, 1000);
  }

  async function completeSession() {
    clearInterval(session.timerId);
    const endedAt = new Date();
    const entry = {
      activityName: session.activityName,
      type: session.type,
      goalIds: session.islandId ? [session.islandId] : [],
      date: session.startedAt.toISOString(),
      startTime: session.startedAt.toTimeString().slice(0, 5),
      endTime: endedAt.toTimeString().slice(0, 5),
      plannedDurationMin: session.totalSeconds / 60,
      actualDurationMin: session.totalSeconds / 60,
      pomodorosCompleted: 1,
      interruptions: session.interruptions,
      completionStatus: "completed",
      notes: session.notes,
    };
    await finishAndLog(entry, true);
  }

  async function cancelSession() {
    clearInterval(session.timerId);
    const elapsedMin = Math.round((session.totalSeconds - session.remaining) / 60);
    if (elapsedMin >= 5) {
      const endedAt = new Date();
      const entry = {
        activityName: session.activityName,
        type: session.type,
        goalIds: session.islandId ? [session.islandId] : [],
        date: session.startedAt.toISOString(),
        startTime: session.startedAt.toTimeString().slice(0, 5),
        endTime: endedAt.toTimeString().slice(0, 5),
        plannedDurationMin: session.totalSeconds / 60,
        actualDurationMin: elapsedMin,
        pomodorosCompleted: 0,
        interruptions: session.interruptions,
        completionStatus: "abandoned",
        notes: session.notes,
      };
      await finishAndLog(entry, false);
      showToast("Session logged as partial — every real minute still counts.");
    } else {
      showToast("Session cancelled — too short to log.");
      resetToSetup();
    }
  }

  async function finishAndLog(entry, completed) {
    await LifeOceanData.addLog(entry);
    const boat = await LifeOceanData.getBoatState();
    const effort = AIEngine.inferEffort(entry);
    const coinsEarned = Math.round(4 + effort * 3);
    boat.coins += coinsEarned;
    const prevTier = tierForCoins(boat.coins - coinsEarned);
    const newTier = tierForCoins(boat.coins);
    await LifeOceanData.saveBoatState(boat);

    logs = await LifeOceanData.getLogs();
    renderEntries();

    if (completed) {
      playChime();
      if (newTier > prevTier) {
        showToast(`⛵ Session complete! Boat upgraded to ${BOAT_TIERS[newTier].name}. +${coinsEarned} coins`, 4200);
      } else {
        showToast(`🌊 Session complete. +${coinsEarned} coins toward your next boat.`, 3200);
      }
    }
    resetToSetup();
  }

  function resetToSetup() {
    session = null;
    $("#timer-view").hidden = true;
    $("#setup-view").hidden = false;
    $("#setup-form").reset();
    renderDurationChips();
  }

  $("#btn-pause").addEventListener("click", () => {
    if (!session) return;
    session.paused = !session.paused;
    if (session.paused) session.interruptions += 1;
    $("#btn-pause").textContent = session.paused ? "▶ Resume" : "⏸ Pause";
    updateTimerUI();
  });

  $("#btn-cancel").addEventListener("click", () => {
    if (!session) return;
    if (!confirm("End this session early?")) return;
    cancelSession();
  });

  $("#setup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const islandId = $("#s-island").value;
    if (!islandId) return;
    startSession({
      activityName: $("#s-name").value.trim() || "Focus session",
      type: $("#s-type").value,
      islandId,
      notes: $("#s-notes").value,
      minutes: selectedMinutes,
    });
  });

  (async () => {
    const ok = await requireOnboarding();
    if (!ok) return;
    goals = await LifeOceanData.getGoals();
    logs = await LifeOceanData.getLogs();
    renderTypeOptions();
    renderIslandOptions();
    renderDurationChips();
    renderEntries();
  })();
})();
