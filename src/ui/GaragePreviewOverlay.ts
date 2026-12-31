import type { EventBus } from '../core/EventBus';
import type { UpgradeLevels } from '../core/GameState';
import { FUSCA_PAINT_COLORS } from '../entities/FuscaCarVisual';
import {
  UPGRADE_CATALOG,
  getNextUpgradeCost,
  isMaxLevel,
  type UpgradeKey,
} from '../world/UpgradeCatalog';

export interface GarageInitialState {
  colorHex: string;
  coins: number;
  bestDistance: number;
  upgrades: UpgradeLevels;
  muted: boolean;
}

export interface GaragePreviewCallbacks {
  onColorChange: (hex: string) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onWheelTestToggle: (active: boolean) => void;
  onToggleMute: () => void;
  onStartTrack: () => void;
}

export class GaragePreviewOverlay {
  private readonly root: HTMLElement;
  private readonly callbacks: GaragePreviewCallbacks;
  private readonly coinsEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly unsubscribeStats: () => void;

  private coins: number;
  private upgrades: UpgradeLevels;
  private wheelTestActive = false;

  constructor(
    root: HTMLElement,
    events: EventBus,
    initial: GarageInitialState,
    callbacks: GaragePreviewCallbacks,
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.coins = initial.coins;
    this.upgrades = { ...initial.upgrades };

    const swatchesHtml = FUSCA_PAINT_COLORS.map(
      (c) => `
        <button
          type="button"
          class="swatch-btn${c.hex.toLowerCase() === initial.colorHex.toLowerCase() ? ' is-active' : ''}"
          style="background:${c.hex}"
          data-color="${c.hex}"
          aria-label="Pintura ${c.label}"
          title="${c.label}"
        ></button>
      `,
    ).join('');

    this.root.innerHTML = `
      <div class="hud-shell">
        <header class="hud-top">
          <div class="brand-card">
            <h1 class="brand-title">TOY RIDE</h1>
            <p class="brand-subtitle">Oficina do Fusca</p>
          </div>
          <div class="garage-top-right">
            <div class="bank-pill" aria-live="polite">
              <div class="bank-coins" data-el="coins">🪙 ${initial.coins}</div>
              <div class="bank-meta">
                <span data-el="best">Rec ${initial.bestDistance.toFixed(0)}m</span>
                <span>·</span>
                <span data-stat="fps">60 FPS</span>
              </div>
            </div>
            <button
              type="button"
              class="toy-btn toy-btn--blue mute-icon-btn"
              data-action="mute"
              aria-label="Alternar som"
            >${initial.muted ? '🔇' : '🔊'}</button>
          </div>
        </header>

        <footer class="hud-bottom">
          <p class="hud-hint">Arraste p/ girar 360° · Upgrades permanentes</p>
          <section class="garage-panel" aria-label="Oficina de Upgrades Permanentes">
            <div class="garage-row">
              <div class="color-swatches">${swatchesHtml}</div>
              <button
                type="button"
                class="toy-btn toy-btn--blue spin-test-btn"
                data-action="wheel-test"
              >Testar Rodas</button>
            </div>
            <div class="upgrade-grid" data-el="upgrade-grid"></div>
            <button
              type="button"
              class="toy-btn toy-btn--green garage-play-btn"
              data-action="start-track"
            >IR PARA A PISTA!</button>
          </section>
        </footer>
      </div>
    `;

    this.coinsEl = this.root.querySelector<HTMLElement>('[data-el="coins"]')!;
    this.bestEl = this.root.querySelector<HTMLElement>('[data-el="best"]')!;
    this.fpsEl = this.root.querySelector<HTMLElement>('[data-stat="fps"]')!;
    this.gridEl = this.root.querySelector<HTMLElement>('[data-el="upgrade-grid"]')!;
    this.muteBtn = this.root.querySelector<HTMLButtonElement>('[data-action="mute"]')!;

    this.renderUpgradeGrid();
    this.root.addEventListener('click', this.handleClick);

    this.unsubscribeStats = events.on('stats:tick', ({ fps }) => {
      this.fpsEl.textContent = `${fps} FPS`;
    });
  }

  private renderUpgradeGrid(): void {
    this.gridEl.innerHTML = UPGRADE_CATALOG.map((def) => {
      const level = Math.min(def.maxLevel, Math.max(1, this.upgrades[def.key]));
      const maxed = isMaxLevel(def.key, level);
      const nextCost = getNextUpgradeCost(def.key, level);
      const affordable = nextCost !== null && this.coins >= nextCost;
      const tierLabel = def.tierLabels?.[level - 1];
      const visualHint = !maxed && def.visualHint ? def.visualHint(level + 1) : null;

      let pips = '';
      for (let i = 1; i <= def.maxLevel; i += 1) {
        pips += `<span class="upg-pip${i <= level ? ' is-filled' : ''}"></span>`;
      }

      const btnClass = maxed
        ? 'upg-buy-btn is-max'
        : affordable
          ? 'upg-buy-btn is-affordable'
          : 'upg-buy-btn';

      const btnText = maxed ? 'MÁX' : `🪙 ${nextCost}`;
      const subText = visualHint ?? tierLabel ?? def.shortDesc;

      return `
        <article class="upg-card${affordable ? ' is-affordable' : ''}${maxed ? ' is-max' : ''}" data-upg-card="${def.key}">
          <div class="upg-head">
            <span class="upg-name">${def.name}</span>
            <span class="upg-lv">${maxed ? 'MÁX' : `Nv.${level}/${def.maxLevel}`}</span>
          </div>
          <div class="upg-pips" aria-hidden="true">${pips}</div>
          <div class="upg-desc">${subText}</div>
          <button
            type="button"
            class="${btnClass}"
            data-buy="${def.key}"
            ${maxed || !affordable ? 'disabled' : ''}
          >${btnText}</button>
        </article>
      `;
    }).join('');
  }

  public updateState(coins: number, upgrades: UpgradeLevels, muted: boolean, bestDistance?: number): void {
    this.coins = coins;
    this.upgrades = { ...upgrades };
    this.coinsEl.textContent = `🪙 ${coins}`;
    if (typeof bestDistance === 'number') {
      this.bestEl.textContent = `Rec ${bestDistance.toFixed(0)}m`;
    }
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.renderUpgradeGrid();
  }

  private readonly handleClick = (event: Event): void => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof HTMLElement)) return;
    const target = rawTarget.closest('button');
    if (!(target instanceof HTMLButtonElement)) return;

    const colorHex = target.dataset.color;
    if (colorHex) {
      this.root.querySelectorAll('.swatch-btn').forEach((el) => {
        el.classList.toggle('is-active', el === target);
      });
      this.callbacks.onColorChange(colorHex);
      return;
    }

    const buyKey = target.dataset.buy as UpgradeKey | undefined;
    if (buyKey && !target.disabled) {
      this.callbacks.onBuyUpgrade(buyKey);
      return;
    }

    if (target.dataset.action === 'wheel-test') {
      this.wheelTestActive = !this.wheelTestActive;
      target.classList.toggle('is-active', this.wheelTestActive);
      target.textContent = this.wheelTestActive ? 'Parar Rodas' : 'Testar Rodas';
      this.callbacks.onWheelTestToggle(this.wheelTestActive);
      return;
    }

    if (target.dataset.action === 'mute') {
      this.callbacks.onToggleMute();
      return;
    }

    if (target.dataset.action === 'start-track') {
      this.callbacks.onStartTrack();
    }
  };

  public dispose(): void {
    this.root.removeEventListener('click', this.handleClick);
    this.unsubscribeStats();
    this.root.innerHTML = '';
  }
}
