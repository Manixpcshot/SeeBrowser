// In-app updates (Tauri `updater` plugin): check → download → install → relaunch.
//
// Everything here is optional by design: in the web demo (or if the plugin is
// missing) the calls resolve to `null`/no-op and the UI falls back to the
// manual GitHub check on see://about.
import { bus } from "./bus";
import { isTauriHost } from "./host";

export type UpdatePhase = "idle" | "checking" | "available" | "downloading" | "ready" | "error";

export interface UpdateInfo {
  version: string;
  notes: string;
}

export const updateState: {
  phase: UpdatePhase;
  info: UpdateInfo | null;
  progress: number;
  error: string;
} = {
  phase: "idle",
  info: null,
  progress: 0,
  error: "",
};

/** The `Update` handle returned by `check()`, kept for `installUpdate()`. */
type PendingUpdate = {
  version: string;
  body?: string;
  downloadAndInstall: (cb: (event: UpdateEvent) => void) => Promise<void>;
};

type UpdateEvent = {
  event: "Started" | "Progress" | "Finished";
  data: { contentLength?: number; chunkLength?: number };
};

let pending: PendingUpdate | null = null;
let running = false;

function announce(): void {
  bus.emit("update", undefined);
}

function message(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

async function loadPlugin(): Promise<typeof import("@tauri-apps/plugin-updater") | null> {
  if (!isTauriHost) return null;
  try {
    return await import("@tauri-apps/plugin-updater");
  } catch {
    return null;
  }
}

/** Asks the update endpoint whether a newer signed build exists. */
export async function checkForUpdate(options: { silent?: boolean } = {}): Promise<UpdateInfo | null> {
  if (running) return updateState.info;
  const plugin = await loadPlugin();
  if (!plugin) {
    updateState.phase = "error";
    updateState.error = "updater-unavailable";
    announce();
    return null;
  }
  running = true;
  updateState.phase = "checking";
  updateState.error = "";
  if (!options.silent) announce();
  try {
    const found = await plugin.check();
    if (!found) {
      updateState.phase = "idle";
      updateState.info = null;
      pending = null;
      announce();
      return null;
    }
    pending = found as unknown as PendingUpdate;
    updateState.info = { version: found.version, notes: typeof found.body === "string" ? found.body : "" };
    updateState.phase = "available";
    announce();
    return updateState.info;
  } catch (error) {
    updateState.phase = "error";
    updateState.error = message(error);
    announce();
    return null;
  } finally {
    running = false;
  }
}

/** Downloads, verifies and installs the pending update, then relaunches. */
export async function installUpdate(): Promise<boolean> {
  if (!pending) return false;
  updateState.phase = "downloading";
  updateState.progress = 0;
  announce();
  try {
    let total = 0;
    let received = 0;
    await pending.downloadAndInstall((event) => {
      if (event.event === "Started") {
        total = event.data.contentLength ?? 0;
      } else if (event.event === "Progress") {
        received += event.data.chunkLength ?? 0;
        updateState.progress = total > 0 ? Math.min(1, received / total) : 0;
        announce();
      } else if (event.event === "Finished") {
        updateState.phase = "ready";
        updateState.progress = 1;
        announce();
      }
    });
    const process = await import("@tauri-apps/plugin-process");
    await process.relaunch();
    return true;
  } catch (error) {
    updateState.phase = "error";
    updateState.error = message(error);
    announce();
    return false;
  }
}

/** Background check shortly after boot (desktop only, never blocks the shell). */
export function autoCheckForUpdates(delayMs = 4000): void {
  if (!isTauriHost) return;
  window.setTimeout(() => {
    void checkForUpdate({ silent: true });
  }, delayMs);
}
