import '@testing-library/jest-dom/vitest'

// jsdom n'implémente pas l'ouverture des <dialog> : on simule l'attribut `open` et le focus initial.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
  this.querySelector<HTMLElement>('input:not([hidden]), select, button')?.focus()
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}
