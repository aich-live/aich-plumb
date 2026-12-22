// Time the network calculation alone, excluding worker startup and message transfer.
// Echo the request number so a newer slider value supersedes an older result.
import { solve } from "./house.mjs";

self.onmessage = ({ data: { settings, id } }) => {
  const start = performance.now();
  const result = solve(settings);
  self.postMessage({ id, result, ms: performance.now() - start });
};
