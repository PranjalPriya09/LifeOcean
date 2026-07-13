/**
 * AI ENGINE (v1 — rule-based, runs entirely client-side)
 * -----------------------------------------------------------------------
 * This file plays the role described in the brief as "the AI": it reads
 * logged activity and decides — the user never manually steers the boat.
 *
 * v1 is intentionally NOT a call to a hosted LLM: it's a transparent,
 * inspectable set of rules so behaviour is explainable and free to run.
 * The functions below are written as the seams where a v2 could swap in
 * a real model (e.g. an embedding-similarity engine for goal clustering,
 * or an LLM call that reads `logs` + `goals` and returns the same shape
 * this file returns) — see the docblock on each function.
 * -----------------------------------------------------------------------
 */

const AIEngine = (() => {
  const HALF_LIFE_DAYS = 5; // a log's influence halves every 5 days

  function daysBetween(a, b) {
    return Math.abs(a - b) / (1000 * 60 * 60 * 24);
  }

  function decayWeight(daysAgo) {
    return Math.pow(0.5, daysAgo / HALF_LIFE_DAYS);
  }

  /**
   * Replaces the old manual "intensity" slider. A Pomodoro session already
   * tells us everything we need: how long it ran, whether it was finished,
   * and how many times it was interrupted. This turns that into the same
   * 1–5 weight the rest of the engine expects, with no self-report required.
   */
  function inferEffort(log) {
    if (typeof log.intensity === "number") return log.intensity; // legacy logs
    const minutes = log.actualDurationMin ?? log.plannedDurationMin ?? 25;
    const pomUnits = minutes / 25;
    const interruptions = log.interruptions || 0;
    const completedBonus = log.completionStatus === "completed" ? 0.4 : log.completionStatus === "partial" ? 0.1 : -0.3;
    const raw = 1 + pomUnits * 0.9 - interruptions * 0.3 + completedBonus;
    return Math.max(0.5, Math.min(5, raw));
  }

  /**
   * v2 seam: replace this with an embeddings-similarity lookup so a log
   * entry can influence goals it wasn't explicitly tagged with (e.g. a
   * "system design interview prep" log nudging both "Get Job" and
   * "Prepare for Masters"). v1 uses only the explicit goalIds on the log.
   */
  function goalScores(goals, logs, now = new Date()) {
    const scores = new Map(goals.map((g) => [g.id, { total: 0, last7: 0, prev7: 0, lastActivity: null }]));
    for (const log of logs) {
      const logDate = new Date(log.date);
      const daysAgo = daysBetween(now, logDate);
      const weight = decayWeight(daysAgo) * inferEffort(log);
      for (const goalId of log.goalIds || []) {
        const s = scores.get(goalId);
        if (!s) continue;
        s.total += weight;
        if (daysAgo <= 7) s.last7 += weight;
        else if (daysAgo <= 14) s.prev7 += weight;
        if (!s.lastActivity || logDate > s.lastActivity) s.lastActivity = logDate;
      }
    }
    return scores;
  }

  /**
   * Decides which goal the boat is currently sailing toward, and how
   * confident that call is. Confidence is deliberately conservative: a
   * thin margin between the top two goals means the AI is genuinely
   * unsure, which the UI surfaces instead of pretending certainty.
   */
  function currentTrajectory(goals, logs, now = new Date()) {
    if (!goals.length) return null;
    const scores = goalScores(goals, logs, now);
    const ranked = goals
      .filter((g) => !g.reached)
      .map((g) => ({ goal: g, ...scores.get(g.id) }))
      .sort((a, b) => b.total - a.total);

    if (!ranked.length) return null;
    const top = ranked[0];
    const runnerUp = ranked[1];
    const margin = runnerUp ? top.total - runnerUp.total : top.total;
    const scale = Math.max(top.total, 1);
    let confidence = Math.min(1, 0.35 + (margin / scale) * 0.65);
    if (top.total === 0) confidence = 0; // literally no logged activity yet

    const velocity = top.last7 - top.prev7; // positive = accelerating
    return { goal: top.goal, score: top.total, confidence, velocity, ranked };
  }

  /**
   * Rough "estimated arrival" — a lighthearted, non-authoritative number.
   * Distance is approximated from the goal's dependency depth (more
   * prerequisite islands = further away) and velocity from recent logs.
   */
  function estimateArrival(trajectory, islandDepth) {
    if (!trajectory || trajectory.score <= 0) return null;
    const distanceUnits = 3 + (islandDepth || 0) * 2;
    const dailyRate = Math.max(trajectory.score / 14, 0.15);
    const days = Math.round(distanceUnits / dailyRate);
    return Math.min(days, 365);
  }

  /**
   * Weather is a mood-ring for behaviour, not a literal forecast.
   * v2 seam: could incorporate sentiment from journal notes.
   */
  function currentWeather(logs, now = new Date()) {
    const last7 = logs.filter((l) => daysBetween(now, new Date(l.date)) <= 7);
    const last3 = logs.filter((l) => daysBetween(now, new Date(l.date)) <= 3);
    const activeDaysLast7 = new Set(last7.map((l) => new Date(l.date).toDateString())).size;
    const distinctCategoriesLast7 = new Set(last7.map((l) => l.type)).size;
    const avgIntensityLast3 = last3.length ? last3.reduce((s, l) => s + (l.intensity || 3), 0) / last3.length : 0;

    if (logs.length === 0) return { id: "fog", label: "Fog", desc: "No log entries yet — the horizon is unclear." };
    if (activeDaysLast7 === 0) return { id: "fog", label: "Fog", desc: "No activity in the last week. Visibility is low." };
    if (avgIntensityLast3 >= 4.5 && last3.length >= 4)
      return { id: "storm", label: "Storm", desc: "Very high intensity, back-to-back, in the last 3 days — a burnout pattern." };
    if (activeDaysLast7 >= 6)
      return { id: "calm", label: "Calm waters", desc: "Consistent daily progress this week." };
    if (distinctCategoriesLast7 >= 4)
      return { id: "current", label: "Strong current", desc: "Activity is spread across many areas — new opportunities pulling at the boat." };
    if (activeDaysLast7 <= 2)
      return { id: "whirlpool", label: "Whirlpool", desc: "Sparse, scattered activity — easy to feel like you're circling." };
    return { id: "calm", label: "Steady", desc: "Moderate, workable progress." };
  }

  /**
   * Resource + sinking simulation. Called on page load; derives resource
   * levels purely from log history + current boat tier capacity, so it's
   * always consistent no matter when the user last opened the app.
   */
  function computeSurvival(logs, tier, now = new Date()) {
    const resources = { food: 55, water: 55, energy: 55, morale: 55, hope: 55 };
    const RESOURCE_BY_TYPE = {
      work: "food", coding: "food", project: "food", meeting: "food",
      study: "water", reading: "water",
      exercise: "energy",
      meditation: "hope",
      social: "morale",
      milestone: "all",
    };

    // walk the last 21 days, oldest to newest, applying gentle decay/recovery
    let consecutiveInactive = 0;
    let maxConsecutiveInactive = 0;
    let streakDays = 0;
    let sawAnyDay = false;

    for (let i = 20; i >= 0; i--) {
      const day = new Date(now);
      day.setDate(day.getDate() - i);
      const dayKey = day.toDateString();
      const dayLogs = logs.filter((l) => new Date(l.date).toDateString() === dayKey);

      if (dayLogs.length > 0) {
        sawAnyDay = true;
        consecutiveInactive = 0;
        streakDays = i === 0 ? streakDays + 1 : streakDays; // rough running streak, refined below
        for (const log of dayLogs) {
          const bump = 3 + inferEffort(log);
          const target = RESOURCE_BY_TYPE[log.type] || "morale";
          if (target === "all") {
            Object.keys(resources).forEach((k) => (resources[k] = Math.min(100, resources[k] + bump * 0.6)));
          } else {
            resources[target] = Math.min(100, resources[target] + bump);
            resources.morale = Math.min(100, resources.morale + bump * 0.2); // any progress lifts morale a little
          }
        }
      } else {
        consecutiveInactive += 1;
        maxConsecutiveInactive = Math.max(maxConsecutiveInactive, consecutiveInactive);
        const graceDays = tier.capacity;
        const overGrace = Math.max(0, consecutiveInactive - graceDays);
        const drain = 1.5 + overGrace * 2.2; // drains faster the longer the boat's tolerance is exceeded
        Object.keys(resources).forEach((k) => (resources[k] = Math.max(0, resources[k] - drain)));
      }
    }

    // real streak: consecutive active days ending today
    let realStreak = 0;
    for (let i = 0; i < 60; i++) {
      const day = new Date(now);
      day.setDate(day.getDate() - i);
      const has = logs.some((l) => new Date(l.date).toDateString() === day.toDateString());
      if (has) realStreak++;
      else break;
    }

    const avgResource = Object.values(resources).reduce((a, b) => a + b, 0) / 5;
    const sinking = maxConsecutiveInactive > tier.capacity && consecutiveInactive > tier.capacity;
    const waterlinePct = Math.max(0, Math.min(100, avgResource));

    return {
      resources,
      sinking,
      consecutiveInactiveDays: consecutiveInactive,
      streakDays: realStreak,
      waterlinePct,
      hasAnyActivity: sawAnyDay,
    };
  }

  /**
   * Plain-language explanations — this is the "why did my boat move"
   * feature from the brief. Every line here is derived from a concrete
   * number above it, nothing is invented.
   */
  function generateInsights(goals, logs, trajectory, weather, survival) {
    const insights = [];
    const now = new Date();

    if (!logs.length) {
      insights.push("No activity logged yet. Log a session in the Ship's Log to set the boat moving.");
      return insights;
    }

    if (trajectory && trajectory.goal) {
      const last7Sessions = logs.filter(
        (l) => (l.goalIds || []).includes(trajectory.goal.id) && daysBetween(now, new Date(l.date)) <= 7
      ).length;
      if (last7Sessions > 0) {
        insights.push(
          `The boat is sailing toward "${trajectory.goal.title}" — ${last7Sessions} logged session${last7Sessions === 1 ? "" : "s"} in the last 7 days, more than any other goal.`
        );
      }
      if (trajectory.velocity > 0.5) {
        insights.push(`Momentum toward "${trajectory.goal.title}" is building — this week outpaced last week.`);
      } else if (trajectory.velocity < -0.5) {
        insights.push(`Momentum toward "${trajectory.goal.title}" is cooling compared to last week.`);
      }
      if (trajectory.confidence < 0.4 && trajectory.confidence > 0) {
        insights.push(`Confidence in this trajectory is low — activity is split fairly evenly across a few goals.`);
      }
    }

    // drifting goals: goals with no activity in 14+ days while others are active
    const scores = goalScores(goals, logs, now);
    goals.filter((g) => !g.reached).forEach((g) => {
      const s = scores.get(g.id);
      if (s && s.lastActivity) {
        const idleDays = Math.round(daysBetween(now, s.lastActivity));
        if (idleDays >= 14) {
          insights.push(`"${g.title}" hasn't seen a logged session in ${idleDays} days — that island is starting to fade from view.`);
        }
      }
    });

    if (weather.id === "storm") {
      insights.push("Recent sessions have been very high intensity with little rest — this often precedes burnout.");
    }
    if (weather.id === "fog") {
      insights.push("Low visibility: without recent logs, the AI can't tell which direction reflects your real priorities right now.");
    }
    if (survival.consecutiveInactiveDays > 0) {
      insights.push(`${survival.consecutiveInactiveDays} day${survival.consecutiveInactiveDays === 1 ? "" : "s"} since the last log.`);
    }

    return insights.slice(0, 6);
  }

  return { goalScores, currentTrajectory, estimateArrival, currentWeather, computeSurvival, generateInsights, decayWeight, inferEffort };
})();
