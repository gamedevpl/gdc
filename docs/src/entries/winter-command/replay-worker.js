import { restore, simulate, checkpoint } from "./replay.js";
import { predict } from "./arrival-planner.js";

self.onmessage = ({ data }) => {
  if (data.op) {
    const { op } = restore(data);
    self.postMessage(predict(op));
    return;
  }
  self.postMessage(checkpoint(simulate(data.actions, data.until, { stage: data.stage ?? 0 })));
};
