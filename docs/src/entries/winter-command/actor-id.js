// Keep the original soldier IDs for both sides and reserve 1024–2047
// for vehicles. A brigade can field more than 16 platoons per side.
export function soldierId(group, seat) {
  const block = Math.floor(group.id / 16);
  return block * 2048 + (group.side === "red" ? 512 : 0) + (group.id % 16) * 32 + seat;
}
export const redSoldier = (id) => (id & 512) !== 0;
export const platoonIndex = (id) => Math.floor(id / 2048) * 16 + Math.floor((id % 512) / 32);
