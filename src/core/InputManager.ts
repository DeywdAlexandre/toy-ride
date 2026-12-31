export interface PointerDragState {
  active: boolean;
  pointerId: number | null;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  deltaX: number;
  deltaY: number;
}

export interface InputState {
  steer: number;
  pointerSteer: number;
  pointerActive: boolean;
  boost: boolean;
  drag: PointerDragState;
}

export interface PullCallbacks {
  onPullStart?: (x: number, y: number) => void;
  onPullMove?: (dx: number, dy: number, x: number, y: number) => void;
  onPullEnd?: (dx: number, dy: number) => void;
  onOrbitDelta?: (dx: number, dy: number) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class InputManager {
  private readonly element: HTMLElement;
  private readonly callbacks: PullCallbacks;
  private readonly keys = new Set<string>();
  private lastX = 0;
  private lastY = 0;
  private readonly drag: PointerDragState = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    deltaX: 0,
    deltaY: 0,
  };

  constructor(element: HTMLElement, callbacks: PullCallbacks = {}) {
    this.element = element;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  private computePointerSteer(): number {
    if (!this.drag.active) return 0;

    // Se o usuario arrasta horizontalmente, responde de forma proporcional e super precisa
    if (Math.abs(this.drag.deltaX) >= 10) {
      return clamp(this.drag.deltaX / 68, -1, 1);
    }

    // Se apenas toca/segura em um lado da tela sem arrastar, vira suavemente para aquele lado
    const width = Math.max(1, window.innerWidth);
    const ratio = this.drag.currentX / width;
    if (ratio < 0.44) return -0.78;
    if (ratio > 0.56) return 0.78;
    return 0;
  }

  public getState(): InputState {
    const left =
      this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0;
    const right =
      this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0;
    const boost =
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');

    return {
      steer: right - left,
      pointerSteer: this.computePointerSteer(),
      pointerActive: this.drag.active,
      boost,
      drag: { ...this.drag },
    };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    this.keys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.resetDrag();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.drag.active) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    try {
      this.element.setPointerCapture(event.pointerId);
    } catch {
      // Alguns navegadores ou eventos sinteticos nao aceitam setPointerCapture
    }
    this.drag.active = true;
    this.drag.pointerId = event.pointerId;
    this.drag.startX = event.clientX;
    this.drag.startY = event.clientY;
    this.drag.currentX = event.clientX;
    this.drag.currentY = event.clientY;
    this.drag.deltaX = 0;
    this.drag.deltaY = 0;
    this.lastX = event.clientX;
    this.lastY = event.clientY;

    this.callbacks.onPullStart?.(event.clientX, event.clientY);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.drag.active || this.drag.pointerId !== event.pointerId) return;

    const stepX = event.clientX - this.lastX;
    const stepY = event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;

    this.drag.currentX = event.clientX;
    this.drag.currentY = event.clientY;
    this.drag.deltaX = event.clientX - this.drag.startX;
    this.drag.deltaY = event.clientY - this.drag.startY;

    this.callbacks.onPullMove?.(
      this.drag.deltaX,
      this.drag.deltaY,
      event.clientX,
      event.clientY,
    );
    this.callbacks.onOrbitDelta?.(stepX, stepY);
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (!this.drag.active || this.drag.pointerId !== event.pointerId) return;
    const dx = this.drag.deltaX;
    const dy = this.drag.deltaY;
    try {
      if (this.element.hasPointerCapture(event.pointerId)) {
        this.element.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignora caso captura ja tenha sido liberada
    }
    this.resetDrag();
    this.callbacks.onPullEnd?.(dx, dy);
  };

  private resetDrag(): void {
    this.drag.active = false;
    this.drag.pointerId = null;
    this.drag.deltaX = 0;
    this.drag.deltaY = 0;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.element.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
