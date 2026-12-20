import { h } from './dom'

export function askPassword(fileName: string, wrong: boolean): Promise<string | null> {
  return new Promise((resolve) => {
    // Settled from submit, cancel and the button rather than the dialog's close event, which can arrive late or not at all.
    const finish = (value: string | null) => { dlg.remove(); resolve(value) }
    const input = h<HTMLInputElement>('input', { type: 'password', id: 'pw', autocomplete: 'off', required: true })
    const dlg = h<HTMLDialogElement>('dialog.dialog', { 'aria-labelledby': 'pw-title', oncancel: () => finish(null) },
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); finish(input.value) } },
        h('h2', { id: 'pw-title' }, wrong ? 'That password did not work' : 'This file is locked'),
        h('label', { for: 'pw' }, `Password for ${fileName}`),
        input,
        h('p.dim', null, 'The password stays in this tab and is not saved.'),
        h('div.dialog-actions', null,
          h('button', { type: 'button', onclick: () => finish(null) }, 'Cancel'),
          h('button.primary', { type: 'submit' }, 'Unlock'))))
    document.body.append(dlg)
    dlg.showModal()
    input.focus()
  })
}
