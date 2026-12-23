type Child = Node | string | false | undefined;

/** Creates an element. Text always goes in as text, never as HTML, because stories are untrusted. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((child) => child !== false && child !== undefined));
  return element;
}

export function button(label: string, onClick: () => void, className = 'action'): HTMLButtonElement {
  return el('button', { type: 'button', className, onclick: onClick }, label);
}
