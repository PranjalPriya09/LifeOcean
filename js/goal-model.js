/**
 * GOAL MODEL
 * Shared vocabulary used by onboarding (creates goals), the AI engine
 * (scores them), and the ocean renderer (draws them as islands).
 */

const CATEGORIES = [
  { id: "career",     label: "Career",           icon: "⚓", color: "#3AAFA9" },
  { id: "learning",   label: "Skills & Learning",icon: "📘", color: "#7FA6D6" },
  { id: "health",     label: "Health & Fitness",  icon: "🌿", color: "#7FD6A6" },
  { id: "finance",    label: "Finance",          icon: "🪙", color: "#E8C468" },
  { id: "relationships", label: "Relationships",  icon: "🤝", color: "#E497C4" },
  { id: "creative",   label: "Creative / Side project", icon: "🎨", color: "#C99CE8" },
  { id: "adventure",  label: "Bucket list",       icon: "🗺️", color: "#FF6F51" },
  { id: "mind",       label: "Mind & Reflection", icon: "🌙", color: "#9FB4C7" },
];

function categoryById(id) {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

// Boat progression. `capacity` = how many days the boat tolerates
// inactivity before it starts taking on water. `speed` scales how fast
// the boat visually travels toward its current destination island.
const BOAT_TIERS = [
  { name: "Wooden Plank", capacity: 2, speed: 0.6, coinsToNext: 60 },
  { name: "Bamboo Raft", capacity: 3, speed: 0.7, coinsToNext: 120 },
  { name: "Small Canoe", capacity: 4, speed: 0.8, coinsToNext: 220 },
  { name: "Fishing Boat", capacity: 5, speed: 0.9, coinsToNext: 360 },
  { name: "Sailboat", capacity: 6, speed: 1.0, coinsToNext: 540 },
  { name: "Large Sailboat", capacity: 7, speed: 1.1, coinsToNext: 780 },
  { name: "Merchant Vessel", capacity: 8, speed: 1.2, coinsToNext: 1080 },
  { name: "Explorer Ship", capacity: 9, speed: 1.3, coinsToNext: 1450 },
  { name: "Luxury Ship", capacity: 10, speed: 1.4, coinsToNext: 1900 },
  { name: "Legendary Ship", capacity: 12, speed: 1.6, coinsToNext: Infinity },
];

// Cumulative coin thresholds derived from BOAT_TIERS, so a running total of
// lifetime coins maps to a tier without storing the tier index separately.
function tierForCoins(coins) {
  let cumulative = 0;
  for (let i = 0; i < BOAT_TIERS.length; i++) {
    const next = BOAT_TIERS[i].coinsToNext;
    if (coins < cumulative + next || next === Infinity) return i;
    cumulative += next;
  }
  return BOAT_TIERS.length - 1;
}
function coinsIntoCurrentTier(coins) {
  let cumulative = 0;
  const tierIdx = tierForCoins(coins);
  for (let i = 0; i < tierIdx; i++) cumulative += BOAT_TIERS[i].coinsToNext;
  const into = coins - cumulative;
  const need = BOAT_TIERS[tierIdx].coinsToNext;
  return { into, need };
}

// Rough time each activity type represents, for progress-velocity math.
const ACTIVITY_TYPES = [
  { id: "work", label: "Work session" },
  { id: "study", label: "Study session" },
  { id: "exercise", label: "Exercise" },
  { id: "reading", label: "Reading" },
  { id: "coding", label: "Coding" },
  { id: "meditation", label: "Meditation" },
  { id: "social", label: "Social / relationship time" },
  { id: "project", label: "Project work" },
  { id: "meeting", label: "Meeting" },
  { id: "milestone", label: "Milestone / achievement" },
];

/**
 * Creates a normalized goal/island record from an onboarding form entry.
 * `dependsOn` is an array of other goal `id`s that must be reached first —
 * this is what lets sequential dreams (internship -> job -> masters -> startup)
 * get chained across the ocean instead of scattered randomly.
 */
function makeGoal({ title, category, notes, dependsOn = [], targetDate = null }) {
  return {
    id: "goal_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: title.trim(),
    category,
    notes: notes?.trim() || "",
    dependsOn,
    targetDate,
    createdAt: new Date().toISOString(),
    reached: false,
    reachedAt: null,
  };
}
