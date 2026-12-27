// Keeps track of open overlay surfaces so the native page views can be hidden
// while a floating layer covers the page area.
import { bus } from "../lib/bus";

let count = 0;

export function pushLayer(): void {
  count += 1;
  if (count === 1) bus.emit("overlay", true);
}

export function popLayer(): void {
  count = Math.max(0, count - 1);
  if (count === 0) bus.emit("overlay", false);
}

export const layersOpen = (): boolean => count > 0;
