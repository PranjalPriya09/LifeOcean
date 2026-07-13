(() => {
  function renderOrbit(boat, goals) {
    const tierIndex = tierForCoins(boat.coins);
    const tier = BOAT_TIERS[tierIndex];
    const { into, need } = coinsIntoCurrentTier(boat.coins);
    const isMax = tierIndex === BOAT_TIERS.length - 1;

    $("#next-tier-label").textContent = isMax ? "Legendary Ship" : `Next: ${BOAT_TIERS[tierIndex + 1].name}`;
    $("#next-tier-progress").textContent = isMax ? "Maximum tier reached ★" : `${Math.round(into)} / ${need} coins`;
    $("#tier-progress-bar").style.width = isMax ? "100%" : `${Math.min(100, (into / need) * 100)}%`;

    $("#ship-stats").innerHTML = `
      <p style="margin:4px 0;"><strong>${tier.name}</strong></p>
      <p class="caption" style="margin:2px 0;">Idle tolerance: ${tier.capacity} days</p>
      <p class="caption" style="margin:2px 0;">Speed: ${tier.speed.toFixed(1)}x</p>
      <p class="caption" style="margin:2px 0;">Masts: ${1 + Math.floor(tierIndex / 2)}</p>
    `;

    $("#coin-total").textContent = `${boat.coins} coins earned lifetime`;
    const ICONS = { food: "🍞", water: "💧", energy: "⚡", morale: "🙂", hope: "🌟" };
    const resources = boat.resources || { food: 70, water: 70, energy: 70, morale: 70, hope: 70 };
    $("#mini-resources").innerHTML = Object.entries(resources).map(([k, v]) =>
      `<div class="resource-row"><span class="icon">${ICONS[k]}</span><span class="label">${k[0].toUpperCase() + k.slice(1)}</span><div class="meter calm"><span style="width:${Math.round(v)}%"></span></div><span class="value">${Math.round(v)}%</span></div>`
    ).join("");

    const reachedCount = goals.filter((g) => g.reached).length;
    const achievements = [
      { icon: "🏝️", label: "First Island", earned: reachedCount >= 1 },
      { icon: "🗺️", label: "5 Islands", earned: reachedCount >= 5 },
      { icon: "🔥", label: "7-Day Streak", earned: (boat.streakDays || 0) >= 7 },
      { icon: "⛵", label: "First Upgrade", earned: tierIndex >= 1 },
      { icon: "👑", label: "Legendary Ship", earned: tierIndex >= BOAT_TIERS.length - 1 },
    ];
    $("#achievements").innerHTML = achievements.map((a) =>
      `<span class="badge ${a.earned ? "badge-good" : ""}" title="${a.label}" style="opacity:${a.earned ? 1 : 0.35};">${a.icon}</span>`
    ).join("");

    const list = $("#tier-list");
    list.innerHTML = "";
    BOAT_TIERS.forEach((t, i) => {
      const reached = i <= tierIndex;
      const current = i === tierIndex;
      list.appendChild(el("div", { class: "card row-between", style: current ? "border-color:var(--sea-glow);" : "" }, [
        el("div", { class: "row" }, [
          el("span", { style: "font-size:20px;" }, reached ? "⛵" : "🔒"),
          el("div", {}, [
            el("strong", {}, t.name + (current ? " (current)" : "")),
            el("p", { class: "caption", style: "margin:0;" }, `Capacity ${t.capacity} idle days · Speed ${t.speed.toFixed(1)}x`),
          ]),
        ]),
        el("span", { class: "badge" + (reached ? " badge-good" : "") }, reached ? "Unlocked" : (t.coinsToNext === Infinity ? "—" : `${t.coinsToNext} coins`)),
      ]));
    });

    return tierIndex;
  }

  $("#btn-export").addEventListener("click", async () => {
    const bundle = await LifeOceanData.exportAll();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `life-ocean-backup-${todayInputValue()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded.");
  });

  $("#import-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = JSON.parse(text);
      await LifeOceanData.importAll(bundle);
      showToast("Backup restored. Reloading...");
      setTimeout(() => location.reload(), 800);
    } catch (err) {
      showToast("Couldn't read that file — is it a Life Ocean backup?");
    }
  });

  $("#btn-reset").addEventListener("click", async () => {
    if (!confirm("This deletes all islands, logs, and progress from this browser. Continue?")) return;
    await LifeOceanData.resetAll();
    showToast("Reset. Taking you back to the start...");
    setTimeout(() => (location.href = "onboarding.html"), 800);
  });

  $("#btn-rebuild").addEventListener("click", () => {
    if (!confirm("This opens the Life Map wizard fresh — your current islands stay saved until you finish rebuilding and set sail again. Continue?")) return;
    location.href = "onboarding.html?fresh=1";
  });

  (async () => {
    const boat = await LifeOceanData.getBoatState();
    const goals = await LifeOceanData.getGoals();
    const tierIndex = renderOrbit(boat, goals);
    const canvas = $("#ship-canvas");
    if (window.THREE && canvas) {
      Ship3D.mount(canvas, tierIndex);
    } else if (canvas) {
      canvas.replaceWith(el("div", { style: "display:flex;align-items:center;justify-content:center;height:100%;font-size:64px;" }, "⛵"));
    }
  })();
})();
