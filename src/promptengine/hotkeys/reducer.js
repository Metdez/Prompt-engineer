// Hold-to-talk lifecycle plus the "toggle is ignored while a hold is in progress"
// guard, in one pure place. CommonJS because the main process cannot require .ts.
// Constants are upstream's: MIN_HOLD and COOLDOWN (main.js right-modifier path),
// MAX_HOLD (windowManager.js MAX_PUSH_DURATION_MS).
const MIN_HOLD_MS = 150;
const COOLDOWN_MS = 300;
const MAX_HOLD_MS = 300000;

// phase: idle | armed (down, not yet recording) | recording |
//        interrupted (another key went down while armed; the hold key is still down)
const initial = () => ({ phase: "idle", key: null, downAt: 0, stoppedAt: -Infinity });

function reduce(s, e) {
  const toIdle = (t) => ({ ...initial(), stoppedAt: t });
  switch (e.type) {
    case "holdDown":
      if (e.processing || s.phase !== "idle" || e.t - s.stoppedAt < COOLDOWN_MS) return [s, []];
      return [{ ...s, phase: "armed", key: e.key, downAt: e.t }, ["prepare"]];
    case "holdTimer":
      return s.phase === "armed" ? [{ ...s, phase: "recording" }, ["start"]] : [s, []];
    case "holdInterrupt":
      return s.phase === "armed" ? [{ ...s, phase: "interrupted" }, ["cancelPrepare"]] : [s, []];
    case "holdUp":
      if (s.phase === "idle" || (e.key && s.key && e.key !== s.key)) return [s, []];
      return [toIdle(e.t), { armed: ["cancelPrepare"], recording: ["stop"] }[s.phase] || []];
    case "holdForce":
      if (s.phase === "idle") return [s, []];
      return [
        toIdle(e.t),
        { armed: ["forced", "cancelPrepare"], recording: ["forced", "stop"] }[s.phase] || [],
      ];
    case "toggle":
      return [s, s.phase === "idle" && !e.busy ? ["toggle"] : []];
    default:
      return [s, []];
  }
}

// Owns the state and the two timers; `run(effect, event)` performs each effect.
function createHoldDriver({ run, isProcessing = () => false }) {
  let state = initial();
  let timers = [];
  const dispatch = (event) => {
    const before = state.phase;
    const [next, effects] = reduce(state, { ...event, t: Date.now() });
    state = next;
    if (before === "idle" && next.phase === "armed") {
      timers = [
        setTimeout(() => dispatch({ type: "holdTimer" }), MIN_HOLD_MS),
        setTimeout(() => dispatch({ type: "holdForce", reason: "timeout" }), MAX_HOLD_MS),
      ];
    } else if (next.phase === "idle") {
      timers.forEach(clearTimeout);
      timers = [];
    }
    for (const effect of effects) run(effect, event);
  };
  return {
    down: (key) => dispatch({ type: "holdDown", key, processing: isProcessing() }),
    up: (key) => dispatch({ type: "holdUp", key }),
    interrupt: () => dispatch({ type: "holdInterrupt" }),
    force: (reason) => dispatch({ type: "holdForce", reason }),
    toggle: (busy) => dispatch({ type: "toggle", busy: Boolean(busy) || isProcessing() }),
    get phase() {
      return state.phase;
    },
  };
}

module.exports = { initial, reduce, createHoldDriver, MIN_HOLD_MS, COOLDOWN_MS, MAX_HOLD_MS };
