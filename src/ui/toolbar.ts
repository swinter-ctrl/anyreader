import { h } from './dom'
import { icon, type IconName } from './icons'

export interface ToolButton extends HTMLButtonElement { setActive(on: boolean): void }

/** The strip of controls a viewer can fill. Items appear in the order they are added. */
export class Toolbar {
  readonly el = h('div.tools', { role: 'toolbar', 'aria-label': 'Viewer controls' })

  button(name: IconName, label: string, onclick: () => void): ToolButton {
    const b = h<ToolButton>('button.tool', { type: 'button', title: label, 'aria-label': label, onclick }, icon(name))
    b.setActive = (on) => b.setAttribute('aria-pressed', String(on))
    this.el.append(b)
    return b
  }

  select<T extends string>(label: string, options: readonly (readonly [T, string])[], value: T, onchange: (v: T) => void) {
    const s = h<HTMLSelectElement>('select.tool-select', { 'aria-label': label, title: label }, options.map(([v, t]) => h('option', { value: v }, t)))
    for (const [i, o] of [...s.options].entries()) o.value = options[i][0]
    s.value = value
    s.onchange = () => onchange(s.value as T)
    this.el.append(s)
    return s
  }

  /** Short live text, such as a page count. */
  text(value = ''): HTMLElement {
    const t = h('span.tool-text', { 'aria-live': 'polite' }, value)
    this.el.append(t)
    return t
  }

  input(label: string, props: Record<string, unknown> = {}): HTMLInputElement {
    const i = h<HTMLInputElement>('input.tool-input', { placeholder: label, 'aria-label': label, ...props })
    this.el.append(i)
    return i
  }

  gap() { this.el.append(h('span.tool-gap')) }
}
