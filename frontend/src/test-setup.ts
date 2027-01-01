import '@testing-library/jest-dom/vitest'

// jsdom n'implémente pas l'ouverture des <dialog> : on ne simule que l'attribut `open`.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}
