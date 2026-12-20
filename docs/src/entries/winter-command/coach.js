import { distance, sectors } from "./routes.js";

// Only the guided opening salvo locks to the marked trench. Subsequent
// strikes and clicks outside the drawn area keep their exact coordinates.
export const trenchMark = [sectors.F2.at[0] - 24, sectors.F2.at[1] - 12];
export const lockRadius = 18;

export function guidingRockets(state) {
  return state.coach?.step === 0 && state.op.selected === "F2" && state.weapon === "rockets" &&
    state.mode === "aim" && !state.activeCam?.persp && state.drone.span <= 520;
}

export function aimPoint(state, point) {
  return guidingRockets(state) && distance(point, trenchMark) <= lockRadius ? [...trenchMark] : point;
}

// Called only after the player's order has been accepted. Background
// barrages, spotting flights and fire in a different sector do not count.
export function coachStrike(state, point) {
  if (state.coach?.step === 0 && state.weapon !== "scout" && distance(point, sectors.F2.at) < 139) {
    state.coach.step = 1;
  }
}
