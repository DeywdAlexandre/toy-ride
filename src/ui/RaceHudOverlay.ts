import type { CarTelemetry } from '../physics/RCCarPhysics';
import type { RunRewardBreakdown } from '../world/UpgradeCatalog';

export type RaceOverlayMode = 'aiming' | 'racing' | 'summary';

export interface RaceHudCallbacks {
  onOpenGarage: () => void;
  onOpenStages: () => void;
  onCycleBiome: (dir: -1 | 1) => void;
  onNextStage: () => void;
  onRelaunch: () => void;
  onQuickLaunch: () => void;
  onToggleMute: () => void;
  onTurboChange: (active: boolean) => void;
}

export class RaceHudOverlay {
  private readonly root: HTMLElement;
  private readonly callbacks: RaceHudCallbacks;

  private readonly distEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly coinsEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly progressWrap: HTMLElement;
  private readonly progressFill: HTMLElement;
  private readonly progressCar: HTMLElement;
  private readonly progressBest: HTMLElement;
  private readonly progressEnd: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly aimDock: HTMLElement;
  private readonly tensionFill: HTMLElement;
  private readonly tensionLabel: HTMLElement;
  private readonly driveDock: HTMLElement;
  private readonly driveHint: HTMLElement;
  private readonly batteryFill: HTMLElement;
  private readonly nitroFill: HTMLElement;
  private readonly steerGuide: HTMLElement;
  private readonly steerKnob: HTMLElement;
  private readonly summaryCard: HTMLElement;
  private readonly sumTitle: HTMLElement;
  private readonly sumBadge: HTMLElement;
  private readonly sumDist: HTMLElement;
  private readonly sumCoins: HTMLElement;
  private readonly sumCoinsBreak: HTMLElement;
  private readonly sumSpeed: HTMLElement;
  private readonly sumAir: HTMLElement;
  private readonly sumBank: HTMLElement;
  private readonly nextStageBtn: HTMLButtonElement;
  private readonly garageBtn: HTMLButtonElement;
  private readonly sumGarageBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly turboBtn: HTMLButtonElement;
  private readonly stageLabelEl: HTMLElement;

  private bannerTimer: number | null = null;
  private coinPopTimer: number | null = null;
  private hasSteeredOnce = false;
  private readonly cleanupFns: Array<() => void> = [];

  constructor(root: HTMLElement, callbacks: RaceHudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = `
      <div class="floating-steer-guide" data-el="steer-guide" aria-hidden="true">
        <div class="floating-steer-knob" data-el="steer-knob"></div>
      </div>

      <div class="hud-shell">
        <div style="width:100%; display:flex; flex-direction:column; align-items:center; gap:6px;">
          <header class="race-top-grid">
            <div class="race-metrics" aria-live="polite">
              <div class="metric-block">
                <span class="metric-value" data-el="dist">0.0 m</span>
                <span class="metric-label">Distância</span>
              </div>
              <div class="metric-divider"></div>
              <div class="metric-block">
                <span class="metric-value" data-el="speed">0</span>
                <span class="metric-label">km/h</span>
              </div>
              <div class="metric-divider"></div>
              <div class="metric-block">
                <span class="metric-value metric-value--coin" data-el="coins">🪙 0</span>
                <span class="metric-label" data-el="best">Rec 0m</span>
              </div>
            </div>
            <div class="race-top-actions">
              <button type="button" class="toy-btn toy-btn--primary mini-btn garage-nav-btn" data-action="garage">Garagem</button>
              <button type="button" class="toy-btn toy-btn--blue mini-btn" data-action="mute" aria-label="Alternar som">🔊</button>
              <button type="button" class="toy-btn toy-btn--blue mini-btn" data-action="relaunch" aria-label="Relançar">↻</button>
            </div>
          </header>

          <div class="track-progress hidden" data-el="progress-wrap" aria-hidden="true">
            <span class="track-progress-tag">0m</span>
            <div class="track-progress-bar">
              <div class="track-progress-fill" data-el="progress-fill"></div>
              <div class="track-progress-best" data-el="progress-best"></div>
              <div class="track-progress-car" data-el="progress-car"></div>
            </div>
            <span class="track-progress-tag" data-el="progress-end">320m 🏁</span>
          </div>

          <div class="race-banner" data-el="banner"></div>
        </div>

        <section class="summary-card hidden" data-el="summary" aria-label="Resumo da Corrida">
          <h2 class="summary-title" data-el="sum-title">Fim da Corrida!</h2>
          <div class="summary-badge hidden" data-el="sum-badge">NOVO RECORDE!</div>
          <div class="summary-stats">
            <div class="summary-stat"><strong data-el="sum-dist">0 m</strong><span>Distância</span></div>
            <div class="summary-stat"><strong data-el="sum-coins">🪙 +0</strong><span>Total Ganho</span></div>
            <div class="summary-stat"><strong data-el="sum-speed">0 km/h</strong><span>Veloc. Máx.</span></div>
            <div class="summary-stat"><strong data-el="sum-air">0.0 s</strong><span>Tempo no Ar</span></div>
          </div>
          <div class="summary-breakdown" data-el="sum-break">Pista +0 · Distância +0</div>
          <div class="summary-bank" data-el="sum-bank">Banco: 🪙 0</div>
          <button type="button" class="toy-btn toy-btn--blue next-stage-btn hidden" data-action="next-stage" data-el="next-stage">Próxima Fase →</button>
          <div class="summary-actions">
            <button type="button" class="toy-btn toy-btn--green" data-action="relaunch">Lançar de Novo</button>
            <button type="button" class="toy-btn toy-btn--primary garage-nav-btn" data-action="garage" data-el="sum-garage">Garagem</button>
          </div>
        </section>

        <footer class="hud-bottom">
          <section class="aim-dock" data-el="aim-dock">
            <div class="stage-switcher-row">
              <button type="button" class="stage-arrow-btn" data-action="prev-stage" aria-label="Fase anterior">◀</button>
              <button type="button" class="stage-pill-btn" data-action="open-stages" title="Ver todas as 4 fases">
                <span data-el="stage-label">Fase 1/4 · Quarto (320m)</span>
                <span class="stage-pill-caret">▾</span>
              </button>
              <button type="button" class="stage-arrow-btn" data-action="next-stage-cycle" aria-label="Próxima fase">▶</button>
            </div>
            <div class="stat-bar-head">
              <span>Estilingue</span>
              <span data-el="tension-label">Puxe para trás!</span>
            </div>
            <div class="tension-track">
              <div class="tension-perfect-zone" title="Zona Perfeita"></div>
              <div class="tension-fill" data-el="tension-fill"></div>
            </div>
            <div class="hud-actions" style="grid-template-columns: 1fr auto;">
              <span class="hud-hint" style="display:flex; align-items:center; justify-content:center;">
                Arraste p/ baixo e solte (verde = +25%)
              </span>
              <button type="button" class="toy-btn toy-btn--green" data-action="quick-launch" style="min-height:44px; padding:8px 16px;">Lançar!</button>
            </div>
          </section>

          <section class="hud-bottom hidden" data-el="drive-dock" style="gap:8px;">
            <p class="hud-hint" data-el="drive-hint">Deslize ou toque em qualquer lugar para dirigir</p>
            <div class="drive-footer-row">
              <div class="drive-bars-stack">
                <div class="stat-bar">
                  <div class="stat-bar-head"><span>Bateria RC</span></div>
                  <div class="stat-bar-track"><div class="stat-bar-fill" data-el="battery-fill"></div></div>
                </div>
                <div class="stat-bar">
                  <div class="stat-bar-head"><span>Turbo</span></div>
                  <div class="stat-bar-track"><div class="stat-bar-fill stat-bar-fill--nitro" data-el="nitro-fill"></div></div>
                </div>
              </div>
              <button type="button" class="toy-btn toy-btn--red ctrl-btn--turbo" data-ctrl="turbo">TURBO</button>
            </div>
          </section>
        </footer>
      </div>
    `;

    this.distEl = this.q('[data-el="dist"]');
    this.speedEl = this.q('[data-el="speed"]');
    this.coinsEl = this.q('[data-el="coins"]');
    this.bestEl = this.q('[data-el="best"]');
    this.progressWrap = this.q('[data-el="progress-wrap"]');
    this.progressFill = this.q('[data-el="progress-fill"]');
    this.progressCar = this.q('[data-el="progress-car"]');
    this.progressBest = this.q('[data-el="progress-best"]');
    this.progressEnd = this.q('[data-el="progress-end"]');
    this.bannerEl = this.q('[data-el="banner"]');
    this.aimDock = this.q('[data-el="aim-dock"]');
    this.tensionFill = this.q('[data-el="tension-fill"]');
    this.tensionLabel = this.q('[data-el="tension-label"]');
    this.driveDock = this.q('[data-el="drive-dock"]');
    this.driveHint = this.q('[data-el="drive-hint"]');
    this.batteryFill = this.q('[data-el="battery-fill"]');
    this.nitroFill = this.q('[data-el="nitro-fill"]');
    this.steerGuide = this.q('[data-el="steer-guide"]');
    this.steerKnob = this.q('[data-el="steer-knob"]');
    this.summaryCard = this.q('[data-el="summary"]');
    this.sumTitle = this.q('[data-el="sum-title"]');
    this.sumBadge = this.q('[data-el="sum-badge"]');
    this.sumDist = this.q('[data-el="sum-dist"]');
    this.sumCoins = this.q('[data-el="sum-coins"]');
    this.sumCoinsBreak = this.q('[data-el="sum-break"]');
    this.sumSpeed = this.q('[data-el="sum-speed"]');
    this.sumAir = this.q('[data-el="sum-air"]');
    this.sumBank = this.q('[data-el="sum-bank"]');
    this.nextStageBtn = this.q<HTMLButtonElement>('[data-el="next-stage"]');
    this.garageBtn = this.q<HTMLButtonElement>('header [data-action="garage"]');
    this.sumGarageBtn = this.q<HTMLButtonElement>('[data-el="sum-garage"]');
    this.muteBtn = this.q<HTMLButtonElement>('[data-action="mute"]');
    this.turboBtn = this.q<HTMLButtonElement>('[data-ctrl="turbo"]');
    this.stageLabelEl = this.q('[data-el="stage-label"]');

    this.bindButtons();
  }

  private q<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  private bindButtons(): void {
    const onClick = (ev: Event) => {
      const rawTarget = ev.target;
      if (!(rawTarget instanceof HTMLElement)) return;
      const target = rawTarget.closest('button');
      if (!(target instanceof HTMLButtonElement)) return;
      const action = target.dataset.action;
      if (action === 'garage') this.callbacks.onOpenGarage();
      if (action === 'open-stages') this.callbacks.onOpenStages();
      if (action === 'prev-stage') this.callbacks.onCycleBiome(-1);
      if (action === 'next-stage-cycle') this.callbacks.onCycleBiome(1);
      if (action === 'next-stage') this.callbacks.onNextStage();
      if (action === 'relaunch') this.callbacks.onRelaunch();
      if (action === 'quick-launch') this.callbacks.onQuickLaunch();
      if (action === 'mute') this.callbacks.onToggleMute();
    };
    this.root.addEventListener('click', onClick);
    this.cleanupFns.push(() => this.root.removeEventListener('click', onClick));

    const down = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      this.turboBtn.classList.add('is-pressed');
      this.callbacks.onTurboChange(true);
    };
    const up = () => {
      this.turboBtn.classList.remove('is-pressed');
      this.callbacks.onTurboChange(false);
    };
    this.turboBtn.addEventListener('pointerdown', down);
    this.turboBtn.addEventListener('pointerup', up);
    this.turboBtn.addEventListener('pointerleave', up);
    this.turboBtn.addEventListener('pointercancel', up);
    this.cleanupFns.push(() => {
      this.turboBtn.removeEventListener('pointerdown', down);
      this.turboBtn.removeEventListener('pointerup', up);
      this.turboBtn.removeEventListener('pointerleave', up);
      this.turboBtn.removeEventListener('pointercancel', up);
    });
  }

  public setMode(mode: RaceOverlayMode): void {
    this.aimDock.classList.toggle('hidden', mode !== 'aiming');
    this.driveDock.classList.toggle('hidden', mode !== 'racing');
    this.summaryCard.classList.toggle('hidden', mode !== 'summary');
    this.progressWrap.classList.toggle('hidden', mode !== 'racing');
    if (mode === 'racing') {
      this.hasSteeredOnce = false;
      this.driveHint.classList.remove('hidden');
    } else {
      this.steerGuide.classList.remove('is-active');
      this.turboBtn.classList.remove('is-pressed');
      this.callbacks.onTurboChange(false);
    }
  }

  public setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  public setStageLabel(text: string): void {
    this.stageLabelEl.textContent = text;
  }

  public setUpgradeBadge(available: boolean): void {
    this.garageBtn.classList.toggle('has-upgrade', available);
    this.sumGarageBtn.classList.toggle('has-upgrade', available);
    this.sumGarageBtn.textContent = available ? 'Garagem · Upgrade!' : 'Garagem';
  }

  public setBestDistance(best: number): void {
    this.bestEl.textContent = `Rec ${best.toFixed(0)}m`;
  }

  public updateProgress(distanceM: number, finishZ: number, bestDistance: number): void {
    const pct = Math.max(0, Math.min(100, (distanceM / Math.max(1, finishZ)) * 100));
    this.progressFill.style.width = `${pct.toFixed(1)}%`;
    this.progressCar.style.left = `${pct.toFixed(1)}%`;
    this.progressEnd.textContent = `${finishZ}m 🏁`;
    if (bestDistance > 4) {
      const bestPct = Math.max(0, Math.min(100, (bestDistance / Math.max(1, finishZ)) * 100));
      this.progressBest.style.left = `${bestPct.toFixed(1)}%`;
      this.progressBest.classList.remove('hidden');
    } else {
      this.progressBest.classList.add('hidden');
    }
  }

  public setCoins(coins: number, pop = false): void {
    this.coinsEl.textContent = `🪙 ${coins}`;
    if (!pop) return;
    this.coinsEl.classList.add('is-pop');
    if (this.coinPopTimer !== null) window.clearTimeout(this.coinPopTimer);
    this.coinPopTimer = window.setTimeout(() => {
      this.coinsEl.classList.remove('is-pop');
      this.coinPopTimer = null;
    }, 150);
  }

  public updateSteerGuide(active: boolean, anchorX: number, anchorY: number, steerValue: number): void {
    this.steerGuide.classList.toggle('is-active', active);
    if (!active) return;
    if (!this.hasSteeredOnce && Math.abs(steerValue) > 0.1) {
      this.hasSteeredOnce = true;
      this.driveHint.classList.add('hidden');
    }
    this.steerGuide.style.left = `${anchorX}px`;
    this.steerGuide.style.top = `${anchorY}px`;
    this.steerKnob.style.transform = `translateX(${Math.round(steerValue * 28)}px)`;
  }

  public updateTension(tension: number, isPerfect: boolean): void {
    const pct = Math.round(Math.max(0, Math.min(1, tension)) * 100);
    this.tensionFill.style.width = `${pct}%`;
    if (tension <= 0.03) this.tensionLabel.textContent = 'Puxe para trás!';
    else if (isPerfect) this.tensionLabel.textContent = 'ZONA PERFEITA!';
    else this.tensionLabel.textContent = `${pct}%`;
  }

  public updateTelemetry(t: CarTelemetry): void {
    this.distEl.textContent = `${t.distanceM.toFixed(1)} m`;
    this.speedEl.textContent = `${t.speedKmh}`;
    this.batteryFill.style.width = `${Math.round(t.battery * 100)}%`;
    this.nitroFill.style.width = `${Math.round(t.nitro * 100)}%`;
  }

  public showBanner(text: string, tone: 'green' | 'cyan' | 'gold' = 'green'): void {
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerEl.textContent = text;
    this.bannerEl.className = 'race-banner is-visible';
    if (tone === 'cyan') this.bannerEl.classList.add('race-banner--cyan');
    if (tone === 'gold') this.bannerEl.classList.add('race-banner--gold');
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.classList.remove('is-visible');
      this.bannerTimer = null;
    }, 1800);
  }

  public showSummary(
    t: CarTelemetry,
    rewards: RunRewardBreakdown,
    bankCoins: number,
    isNewRecord: boolean,
    canUpgrade: boolean,
    nextStageLabel: string | null = null,
  ): void {
    this.setMode('summary');
    this.sumTitle.textContent = t.crossedFinish ? 'Linha de Chegada!' : 'Fim da Corrida!';
    this.sumBadge.classList.toggle('hidden', !isNewRecord);
    this.sumDist.textContent = `${t.distanceM.toFixed(1)} m`;
    this.sumCoins.textContent = `🪙 +${rewards.totalCoins}`;
    this.sumSpeed.textContent = `${t.maxSpeedKmh} km/h`;
    this.sumAir.textContent = `${t.airTime.toFixed(1)} s`;

    const parts = [`Pista +${rewards.trackCoins}`, `Distância +${rewards.distanceBonus}`];
    if (rewards.finishBonus > 0) parts.push(`Chegada +${rewards.finishBonus}`);
    this.sumCoinsBreak.textContent = parts.join(' · ');
    this.sumBank.textContent = `Banco Total: 🪙 ${bankCoins}`;
    this.nextStageBtn.classList.toggle('hidden', nextStageLabel === null);
    if (nextStageLabel) this.nextStageBtn.textContent = `Ir p/ ${nextStageLabel} →`;
    this.setUpgradeBadge(canUpgrade);
  }

  public dispose(): void {
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    if (this.coinPopTimer !== null) window.clearTimeout(this.coinPopTimer);
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns.length = 0;
    this.root.innerHTML = '';
  }
}
