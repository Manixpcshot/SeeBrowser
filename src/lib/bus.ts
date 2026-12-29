// A 40-line event bus: modules stay decoupled (state never imports the UI).
export interface BusEvents {
  /** the tab list changed (added / removed / reordered) */
  tabs: void;
  /** a tab's fields changed (title, url, loading, …) — payload: tab id */
  tab: string;
  /** the active tab changed */
  active: void;
  /** settings changed */
  settings: void;
  /** spaces changed or the active space switched */
  spaces: void;
  /** an overlay (menu, palette, modal) opened or closed */
  overlay: boolean;
  /** the in-app updater changed phase (idle/checking/available/downloading/error) */
  update: void;
}

type Handler<T> = (value: T) => void;

class Bus {
  private map = new Map<keyof BusEvents, Set<Handler<never>>>();

  on<K extends keyof BusEvents>(event: K, handler: Handler<BusEvents[K]>): () => void {
    let set = this.map.get(event);
    if (!set) {
      set = new Set();
      this.map.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => set?.delete(handler as Handler<never>);
  }

  emit<K extends keyof BusEvents>(event: K, value: BusEvents[K]): void {
    this.map.get(event)?.forEach((handler) => {
      try {
        (handler as Handler<BusEvents[K]>)(value);
      } catch (err) {
        console.error(`[bus] ${String(event)} handler failed`, err);
      }
    });
  }
}

export const bus = new Bus();
