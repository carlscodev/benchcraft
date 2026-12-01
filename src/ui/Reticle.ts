export class Reticle {
  private readonly dot: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly key: HTMLElement;
  private readonly label: HTMLElement;
  private hidden = false;

  constructor() {
    const root = document.getElementById('hud');
    const dot = document.getElementById('reticle');
    const prompt = document.getElementById('prompt');
    if (!root || !dot || !prompt) throw new Error('HUD no encontrado');
    this.dot = dot;
    this.prompt = prompt;
    this.key = document.createElement('b');
    this.label = document.createElement('span');
    this.prompt.append(this.key, this.label);
    this.hidePrompt();
  }

  setHovered(active: boolean): void {
    this.dot.classList.toggle('is-active', active && !this.hidden);
  }

  showPrompt(key: string, label: string): void {
    this.key.textContent = key ? `[${key}] ` : '';
    this.label.textContent = label;
    this.prompt.classList.add('is-visible');
    if (!this.hidden) this.setHovered(true);
  }

  hidePrompt(): void {
    this.prompt.classList.remove('is-visible');
    if (!this.hidden) this.setHovered(false);
    this.key.textContent = '';
    this.label.textContent = '';
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.dot.classList.toggle('is-hidden', hidden);
    if (hidden) this.setHovered(false);
  }

  get promptVisible(): boolean {
    return this.prompt.classList.contains('is-visible');
  }
}
