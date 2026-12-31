import './ui/styles/theme.css';
import './ui/styles/hud.css';
import './ui/styles/garage.css';
import './ui/styles/race.css';
import './ui/styles/progress.css';
import { GameEngine } from './core/GameEngine';

function showFatalError(container: HTMLElement, message: string): void {
  container.innerHTML = `
    <div class="boot-error" role="alert">
      <h1>Ops! Não deu para iniciar</h1>
      <p>${message}</p>
      <button type="button" class="toy-btn toy-btn--primary" id="retry-boot">
        Tentar novamente
      </button>
    </div>
  `;
  const btn = container.querySelector<HTMLButtonElement>('#retry-boot');
  btn?.addEventListener('click', () => window.location.reload());
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Elementos base do jogo não foram encontrados na página.');
  }

  try {
    const engine = await GameEngine.create(canvas, uiRoot);
    engine.start();

    window.addEventListener('beforeunload', () => {
      engine.dispose();
    });
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Verifique se o WebGL está ativado.';
    console.error('[Toy Ride] Falha na inicialização:', error);
    showFatalError(
      uiRoot,
      `Não foi possível carregar o motor 3D/física. (${detail})`,
    );
  }
}

void bootstrap();
