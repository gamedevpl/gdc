import { banks } from "./audio-banks.js";

// The same magazine shouldn't run through the same list twice. Keep the
// last few draws out of the running even across the shuffle boundary.
export function shuffleBag(items, random = Math.random) {
  if (items.length === 1) return () => items[0];
  const recent = [],
    bag = [];
  return () => {
    if (!bag.length) bag.push(...items);
    const allowed = bag.filter((item) => !recent.includes(item));
    const pick = allowed[Math.floor(random() * allowed.length)];
    bag.splice(bag.indexOf(pick), 1);
    recent.push(pick);
    if (recent.length > Math.max(1, Math.min(3, items.length - 2))) recent.shift();
    return pick;
  };
}

export function groupFor(name, side = "blue") {
  switch (name) {
    case "carbine-a":
    case "carbine-b":
      return "carbine-" + side;
    case "machine":
    case "autogun":
    case "report":
      return name + "-" + side;
    case "impact-1":
    case "impact-2":
      return "impact";
    default:
      return name;
  }
}

// The browser resamples at decode time. Round absolute boundaries so the
// last round stays aligned even at a non-integral number of frames per unit.
export function unpack(ctx, buffer, groups) {
  const frame = (units) => Math.round((units * buffer.sampleRate) / 100);
  let at = 3;
  const clips = new Map();
  for (const [name, lengths] of Object.entries(groups)) {
    const variants = lengths.map((length) => {
      const first = frame(at),
        end = frame(at + length);
      if (end > buffer.length) throw new RangeError("Incomplete audio bank");
      const clip = ctx.createBuffer(buffer.numberOfChannels, end - first, buffer.sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++)
        clip.copyToChannel(buffer.getChannelData(ch).subarray(first, end), ch);
      at += length + 6;
      return clip;
    });
    clips.set(name, shuffleBag(variants));
  }
  return clips;
}

export function createLibrary() {
  const groups = new Map();
  let count = 0,
    variants = 0;
  async function load(ctx, decode, fallback) {
    // Limit temporary PCM allocations while the phone decodes the longest files.
    const queue = Object.entries(banks);
    async function worker() {
      while (queue.length) {
        const [id, layout] = queue.shift();
        try {
          const loaded = unpack(ctx, await decode(id), layout);
          for (const [name, pick] of loaded) {
            groups.set(name, pick);
            variants += layout[name].length;
          }
          count++;
        } catch {
          fallback(layout);
        }
      }
    }
    await Promise.all([worker(), worker()]);
  }
  return {
    load,
    has: (name) => groups.has(groupFor(name)),
    pick: (name, side) => groups.get(groupFor(name, side))?.(),
    stats: () => ({ banks: count, variants }),
  };
}
