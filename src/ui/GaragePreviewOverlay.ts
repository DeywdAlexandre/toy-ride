import type { EventBus } from '../core/EventBus';
import type { UpgradeLevels } from '../core/GameState';
import { FUSCA_PAINT_COLORS } from '../entities/FuscaCarVisual';
import { BIOME_CATALOG, type BiomeId } from '../world/BiomeCatalog';
import { CAR_CATALOG, type CarId } from '../world/CarCatalog';
import {
  UPGRADE_CATALOG,
  getNextUpgradeCost,
  isMaxLevel,
  type UpgradeKey,
} from '../world/UpgradeCatalog';

export type GarageTab = 'upgrades' | 'cars' | 'stages';

export interface GarageInitialState {
  colorHex: string;
  coins: number;
  selectedCarId: CarId;
  unlockedCarIds: CarId[];
  selectedBiomeId: BiomeId;
  unlockedBiomeIds: BiomeId[];
  bestDistanceByBiome: Record<string, number>;
  upgrades: UpgradeLevels;
  muted: boolean;
}

export interface GaragePreviewCallbacks {
  onColorChange: (hex: string) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectOrBuyCar: (carId: CarId) => void;
  onSelectOrBuyBiome: (biomeId: BiomeId) => void;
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
  private readonly bodyEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly unsubscribeStats: () => void;

  private state: GarageInitialState;
  private activeTab: GarageTab = 'upgrades';
  private wheelTestActive = false;

  constructor(
    root: HTMLElement,
    events: EventBus,
    initial: GarageInitialState,
    callbacks: GaragePreviewCallbacks,
    initialTab: GarageTab = 'upgrades',
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.activeTab = initialTab;
    this.state = {
      ...initial,
      upgrades: { ...initial.upgrades },
      unlockedCarIds: [...initial.unlockedCarIds],
      unlockedBiomeIds: [...initial.unlockedBiomeIds],
      bestDistanceByBiome: { ...initial.bestDistanceByBiome },
    };

    const best = this.state.bestDistanceByBiome[this.state.selectedBiomeId] ?? 0;

    this.root.innerHTML = `
      <div class="hud-shell">
        <header class="hud-top">
          <div class="brand-card">
            <h1 class="brand-title">TOY RIDE</h1>
            <p class="brand-subtitle">Oficina & Garagem</p>
          </div>
          <div class="garage-top-right">
            <div class="bank-pill" aria-live="polite">
              <div class="bank-coins" data-el="coins">🪙 ${initial.coins}</div>
              <div class="bank-meta">
                <span data-el="best">Rec ${best.toFixed(0)}m</span>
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
          <section class="garage-panel" aria-label="Oficina">
            <nav class="garage-tabs" role="tablist" aria-label="Seções da Oficina">
              <button type="button" class="garage-tab is-active" data-tab="upgrades" role="tab">Upgrades</button>
              <button type="button" class="garage-tab" data-tab="cars" role="tab">Carros</button>
              <button type="button" class="garage-tab" data-tab="stages" role="tab">Fases</button>
            </nav>
            <div class="garage-tab-body" data-el="tab-body"></div>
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
    this.bodyEl = this.root.querySelector<HTMLElement>('[data-el="tab-body"]')!;
    this.muteBtn = this.root.querySelector<HTMLButtonElement>('[data-action="mute"]')!;

    this.renderBody();
    this.root.addEventListener('click', this.handleClick);
    this.unsubscribeStats = events.on('stats:tick', ({ fps }) => {
      this.fpsEl.textContent = `${fps} FPS`;
    });
  }

  private renderBody(): void {
    this.root.querySelectorAll('.garage-tab').forEach((el) => {
      el.classList.toggle('is-active', (el as HTMLElement).dataset.tab === this.activeTab);
    });

    if (this.activeTab === 'upgrades') {
      this.bodyEl.innerHTML = this.buildUpgradesHtml();
    } else if (this.activeTab === 'cars') {
      this.bodyEl.innerHTML = this.buildCarsHtml();
    } else {
      this.bodyEl.innerHTML = this.buildStagesHtml();
    }
  }

  private buildUpgradesHtml(): string {
    const swatches = FUSCA_PAINT_COLORS.map(
      (c) => `<button type="button" class="swatch-btn${c.hex.toLowerCase() === this.state.colorHex.toLowerCase() ? ' is-active' : ''}" style="background:${c.hex}" data-color="${c.hex}" aria-label="Pintura ${c.label}" title="${c.label}"></button>`,
    ).join('');

    const cards = UPGRADE_CATALOG.map((def) => {
      const level = Math.min(def.maxLevel, Math.max(1, this.state.upgrades[def.key]));
      const maxed = isMaxLevel(def.key, level);
      const nextCost = getNextUpgradeCost(def.key, level);
      const affordable = nextCost !== null && this.state.coins >= nextCost;
      const tierLabel = def.tierLabels?.[level - 1];
      const visualHint = !maxed && def.visualHint ? def.visualHint(level + 1) : null;
      let pips = '';
      for (let i = 1; i <= def.maxLevel; i += 1) {
        pips += `<span class="upg-pip${i <= level ? ' is-filled' : ''}"></span>`;
      }
      const btnClass = maxed ? 'upg-buy-btn is-max' : affordable ? 'upg-buy-btn is-affordable' : 'upg-buy-btn';
      return `
        <article class="upg-card${affordable ? ' is-affordable' : ''}${maxed ? ' is-max' : ''}">
          <div class="upg-head">
            <span class="upg-name">${def.name}</span>
            <span class="upg-lv">${maxed ? 'MÁX' : `Nv.${level}/${def.maxLevel}`}</span>
          </div>
          <div class="upg-pips" aria-hidden="true">${pips}</div>
          <div class="upg-desc">${visualHint ?? tierLabel ?? def.shortDesc}</div>
          <button type="button" class="${btnClass}" data-buy="${def.key}" ${maxed || !affordable ? 'disabled' : ''}>${maxed ? 'MÁX' : `🪙 ${nextCost}`}</button>
        </article>`;
    }).join('');

    return `
      <div class="garage-row">
        <div class="color-swatches">${swatches}</div>
        <button type="button" class="toy-btn toy-btn--blue spin-test-btn${this.wheelTestActive ? ' is-active' : ''}" data-action="wheel-test">${this.wheelTestActive ? 'Parar Rodas' : 'Testar Rodas'}</button>
      </div>
      <div class="upgrade-grid">${cards}</div>`;
  }

  private renderMiniBars(val: number): string {
    let out = '';
    for (let i = 1; i <= 5; i += 1) {
      out += `<span class="upg-pip${i <= val ? ' is-filled' : ''}"></span>`;
    }
    return out;
  }

  private buildCarsHtml(): string {
    const cards = CAR_CATALOG.map((car) => {
      const unlocked = this.state.unlockedCarIds.includes(car.id);
      const selected = this.state.selectedCarId === car.id;
      const affordable = !unlocked && this.state.coins >= car.cost;
      const btnClass = selected
        ? 'upg-buy-btn is-max'
        : unlocked || affordable
          ? 'upg-buy-btn is-affordable'
          : 'upg-buy-btn';
      const btnLabel = selected ? 'Equipado' : unlocked ? 'Usar' : `🪙 ${car.cost}`;
      return `
        <article class="selector-card${selected ? ' is-max' : ''}${affordable ? ' is-affordable' : ''}">
          <div class="upg-head">
            <span class="upg-name">${car.name}</span>
            <span class="car-dot" style="background:${car.defaultColorHex}"></span>
          </div>
          <div class="upg-desc">${car.tagline}</div>
          <div class="mini-stat-row"><span>Vel</span><div class="upg-pips">${this.renderMiniBars(car.bars.velocidade)}</div></div>
          <div class="mini-stat-row"><span>Sal</span><div class="upg-pips">${this.renderMiniBars(car.bars.salto)}</div></div>
          <div class="mini-stat-row"><span>For</span><div class="upg-pips">${this.renderMiniBars(car.bars.forca)}</div></div>
          <button type="button" class="${btnClass}" data-car="${car.id}" ${!unlocked && !affordable ? 'disabled' : ''}>${btnLabel}</button>
        </article>`;
    }).join('');
    return `<div class="selector-grid">${cards}</div>`;
  }

  private buildStagesHtml(): string {
    const cards = BIOME_CATALOG.map((biome) => {
      const unlocked = this.state.unlockedBiomeIds.includes(biome.id);
      const selected = this.state.selectedBiomeId === biome.id;
      const best = this.state.bestDistanceByBiome[biome.id] ?? 0;
      const affordable = !unlocked && this.state.coins >= biome.unlockCost;
      const btnClass = selected
        ? 'upg-buy-btn is-max'
        : unlocked || affordable
          ? 'upg-buy-btn is-affordable'
          : 'upg-buy-btn';
      const btnLabel = selected ? 'Ativa' : unlocked ? 'Jogar' : `🪙 ${biome.unlockCost}`;
      const meta = unlocked
        ? `Rec ${best.toFixed(0)}m · Meta ${biome.finishZ}m`
        : `${biome.unlockDistanceM ?? 160}m anterior ou 🪙 ${biome.unlockCost}`;
      return `
        <article class="selector-card${selected ? ' is-max' : ''}${affordable ? ' is-affordable' : ''}">
          <div class="upg-head">
            <span class="upg-name">${biome.name}</span>
            <span class="car-dot" style="background:${biome.accentHex}"></span>
          </div>
          <div class="upg-desc">${biome.subtitle}</div>
          <div class="stage-meta">${meta}</div>
          <button type="button" class="${btnClass}" data-biome="${biome.id}" ${!unlocked && !affordable ? 'disabled' : ''}>${btnLabel}</button>
        </article>`;
    }).join('');
    return `<div class="selector-grid">${cards}</div>`;
  }

  public updateState(next: Partial<GarageInitialState>): void {
    this.state = {
      ...this.state,
      ...next,
      upgrades: next.upgrades ? { ...next.upgrades } : this.state.upgrades,
      unlockedCarIds: next.unlockedCarIds ? [...next.unlockedCarIds] : this.state.unlockedCarIds,
      unlockedBiomeIds: next.unlockedBiomeIds ? [...next.unlockedBiomeIds] : this.state.unlockedBiomeIds,
      bestDistanceByBiome: next.bestDistanceByBiome
        ? { ...next.bestDistanceByBiome }
        : this.state.bestDistanceByBiome,
    };
    const best = this.state.bestDistanceByBiome[this.state.selectedBiomeId] ?? 0;
    this.coinsEl.textContent = `🪙 ${this.state.coins}`;
    this.bestEl.textContent = `Rec ${best.toFixed(0)}m`;
    this.muteBtn.textContent = this.state.muted ? '🔇' : '🔊';
    this.renderBody();
  }

  private readonly handleClick = (event: Event): void => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof HTMLElement)) return;
    const target = rawTarget.closest('button');
    if (!(target instanceof HTMLButtonElement)) return;

    const tab = target.dataset.tab as GarageTab | undefined;
    if (tab) {
      this.activeTab = tab;
      this.renderBody();
      return;
    }

    const colorHex = target.dataset.color;
    if (colorHex) {
      this.state.colorHex = colorHex;
      this.root.querySelectorAll('.swatch-btn').forEach((el) => el.classList.toggle('is-active', el === target));
      this.callbacks.onColorChange(colorHex);
      return;
    }

    const buyKey = target.dataset.buy as UpgradeKey | undefined;
    if (buyKey && !target.disabled) {
      this.callbacks.onBuyUpgrade(buyKey);
      return;
    }

    const carId = target.dataset.car as CarId | undefined;
    if (carId && !target.disabled) {
      this.callbacks.onSelectOrBuyCar(carId);
      return;
    }

    const biomeId = target.dataset.biome as BiomeId | undefined;
    if (biomeId && !target.disabled) {
      this.callbacks.onSelectOrBuyBiome(biomeId);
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
