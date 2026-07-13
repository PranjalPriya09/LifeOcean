(() => {
  let draftGoals = [];
  let selectedCategory = CATEGORIES[0].id;

  const stepWelcome = $("#step-welcome");
  const stepGoals = $("#step-goals");
  const stepReview = $("#step-review");

  function showStep(step) {
    stepWelcome.hidden = step !== "welcome";
    stepGoals.hidden = step !== "goals";
    stepReview.hidden = step !== "review";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderCategoryChips() {
    const wrap = $("#g-categories");
    wrap.innerHTML = "";
    CATEGORIES.forEach((c) => {
      const chip = el("div", {
        class: "chip" + (c.id === selectedCategory ? " selected" : ""),
        role: "radio",
        "aria-checked": c.id === selectedCategory,
        tabindex: "0",
        onclick: () => { selectedCategory = c.id; renderCategoryChips(); },
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectedCategory = c.id; renderCategoryChips(); } },
      }, `${c.icon} ${c.label}`);
      wrap.appendChild(chip);
    });
  }

  function renderDependsOptions() {
    const sel = $("#g-depends");
    sel.innerHTML = "";
    draftGoals.forEach((g) => {
      const opt = el("option", { value: g.id }, `${categoryById(g.category).icon} ${g.title}`);
      sel.appendChild(opt);
    });
  }

  function renderGoalList() {
    const list = $("#goal-list");
    list.innerHTML = "";
    if (!draftGoals.length) {
      list.appendChild(el("div", { class: "empty" }, [
        el("h3", {}, "No islands yet"),
        el("p", {}, "Add your first dream above — it can be as big or small as you like."),
      ]));
    }
    draftGoals.forEach((g) => {
      const cat = categoryById(g.category);
      const deps = (g.dependsOn || []).map((id) => draftGoals.find((d) => d.id === id)?.title).filter(Boolean);
      const card = el("div", { class: "card row-between" }, [
        el("div", {}, [
          el("div", { class: "row", style: "margin-bottom:4px;" }, [
            el("span", {}, cat.icon),
            el("strong", {}, g.title),
            el("span", { class: "badge" }, cat.label),
          ]),
          deps.length ? el("p", { class: "caption" }, "Depends on: " + deps.join(", ")) : null,
          g.notes ? el("p", { class: "caption" }, g.notes) : null,
        ]),
        el("button", {
          class: "btn btn-ghost btn-sm",
          "aria-label": `Remove ${g.title}`,
          onclick: () => {
            draftGoals = draftGoals.filter((d) => d.id !== g.id).map((d) => ({
              ...d, dependsOn: (d.dependsOn || []).filter((id) => id !== g.id),
            }));
            renderAll();
          },
        }, "Remove"),
      ]);
      list.appendChild(card);
    });
    $("#goal-count").textContent = `${draftGoals.length} island${draftGoals.length === 1 ? "" : "s"} charted`;
    $("#btn-to-review").disabled = draftGoals.length === 0;
  }

  function renderAll() {
    renderCategoryChips();
    renderDependsOptions();
    renderGoalList();
  }

  function renderReview() {
    const wrap = $("#review-groups");
    wrap.innerHTML = "";
    const byCategory = new Map();
    draftGoals.forEach((g) => {
      if (!byCategory.has(g.category)) byCategory.set(g.category, []);
      byCategory.get(g.category).push(g);
    });
    byCategory.forEach((goals, catId) => {
      const cat = categoryById(catId);
      wrap.appendChild(el("div", { class: "card" }, [
        el("div", { class: "row", style: "margin-bottom:var(--sp-3);" }, [
          el("span", { style: "font-size:20px;" }, cat.icon),
          el("h3", { style: "margin:0;" }, cat.label + " region"),
        ]),
        el("div", { class: "row" }, goals.map((g) => el("span", { class: "badge" }, g.title))),
      ]));
    });
  }

  $("#btn-begin").addEventListener("click", () => showStep("goals"));
  $("#btn-sample").addEventListener("click", () => {
    draftGoals = [
      makeGoal({ title: "Land a software internship", category: "career", notes: "" }),
      makeGoal({ title: "Get a full-time job offer", category: "career" }),
      makeGoal({ title: "Learn machine learning fundamentals", category: "learning" }),
      makeGoal({ title: "Run a 10k", category: "health" }),
      makeGoal({ title: "Build an emergency fund", category: "finance" }),
      makeGoal({ title: "Visit Japan", category: "adventure" }),
    ];
    draftGoals[1].dependsOn = [draftGoals[0].id];
    renderAll();
    showStep("goals");
  });

  $("#goal-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = $("#g-title").value.trim();
    if (!title) return;
    const dependsOn = Array.from($("#g-depends").selectedOptions).map((o) => o.value);
    const goal = makeGoal({
      title, category: selectedCategory,
      notes: $("#g-notes").value,
      dependsOn,
      targetDate: $("#g-date").value || null,
    });
    draftGoals.push(goal);
    e.target.reset();
    renderAll();
    $("#g-title").focus();
  });

  $("#btn-to-review").addEventListener("click", () => {
    renderReview();
    showStep("review");
  });
  $("#btn-back-goals").addEventListener("click", () => showStep("goals"));

  $("#btn-set-sail").addEventListener("click", async () => {
    await LifeOceanData.saveGoals(draftGoals);
    await LifeOceanData.saveProfile({ createdAt: new Date().toISOString() });
    showToast("Setting sail...");
    setTimeout(() => (location.href = "map.html"), 500);
  });

  // if goals already exist, skip straight to the goals editor pre-filled (re-entry via "Edit Life Map").
  // A ?fresh=1 query param (used by "Rebuild My Ocean" in Settings) skips that and starts clean.
  (async () => {
    const params = new URLSearchParams(location.search);
    if (params.get("fresh") === "1") {
      draftGoals = [];
      showStep("welcome");
      return;
    }
    const existing = await LifeOceanData.getGoals();
    if (existing && existing.length) {
      draftGoals = existing;
      renderAll();
      showStep("goals");
    }
  })();

  renderAll();
})();
