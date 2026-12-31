import type { GamePhase } from './GameState';

export interface GameEventMap {
  'phase:changed': { phase: GamePhase };
  'physics:spawn-blocks': { count: number };
  'physics:reset': void;
  'stats:tick': {
    fps: number;
    bodies: number;
    aspectMode: 'portrait' | 'landscape';
  };
}

type EventHandler<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<EventHandler<unknown>>>();

  public on<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler);
  }

  public off<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>,
  ): void {
    this.listeners.get(event)?.delete(handler as EventHandler<unknown>);
  }

  public emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends void ? [] : [payload: GameEventMap[K]]
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    const payload = args[0] as unknown;
    for (const handler of set) {
      handler(payload);
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
