import type { Settings } from '../settings.ts';
import { button, el } from './dom.ts';

/** Asks a yes-or-no question. Escape means no. */
export function confirm(question: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = el('dialog', { className: 'dialog' }, el('p', {}, question));
    const choose = (value: boolean) => () => {
      answer = value;
      dialog.close();
    };
    dialog.append(el('div', { className: 'actions' }, button(yes, choose(true)), button(no, choose(false))));
    dialog.onclose = () => {
      dialog.remove();
      resolve(answer);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

type Change = <K extends keyof Settings>(key: K, value: Settings[K]) => void;

export function openSettings(settings: Settings, change: Change): void {
  if (document.querySelector('dialog[open]')) return;

  const toggle = (key: 'tappable' | 'weather' | 'plainFont' | 'reducedMotion', label: string) => {
    const input = el('input', { type: 'checkbox', checked: settings[key] });
    input.onchange = () => change(key, input.checked);
    return el('label', { className: 'setting' }, el('span', {}, label), input);
  };
  const volume = (key: 'music' | 'effects', label: string) => {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings[key]) });
    input.oninput = () => change(key, input.valueAsNumber);
    return el('label', { className: 'setting' }, el('span', {}, label), input);
  };
  const speed = el('select', {});
  for (const [value, label] of [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'All at once']] as const) {
    speed.append(el('option', { value, selected: value === settings.speed }, label));
  }
  speed.onchange = () => change('speed', speed.value as Settings['speed']);

  const dialog = el(
    'dialog',
    { className: 'dialog' },
    el('h2', { id: 'settings-title' }, 'Settings'),
    el('label', { className: 'setting' }, el('span', {}, 'Text appears'), speed),
    toggle('tappable', 'Tap words to act on them'),
    toggle('weather', 'Falling blossom, rain and snow'),
    volume('music', 'Music'),
    volume('effects', 'Rain, wind and bells'),
    toggle('plainFont', 'Plain font'),
    toggle('reducedMotion', 'Reduce motion'),
    el('div', { className: 'actions' }, button('Done', () => dialog.close())),
  );
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
