// Pure text helpers for the shirt's drawn word, kept free of the three.js import so the tests can run
// them in Node (order-shirt.js does the drawing). See scripts/order-shirt.test.js.

// The caret x within the text canvas: the word is centred, so start at its left edge and advance by the
// width of the text before the caret. `measure` is a width function (ctx.measureText(s).width). shortcut:
// a word wider than the canvas is squeezed by fillText's maxWidth but measured unsqueezed, so the caret
// drifts on an over-long word; widen the canvas if the character limit grows.
export function caretX(measure, value, caretIndex, width) {
  const i = Math.max(0, Math.min(caretIndex, value.length));
  return (width - measure(value)) / 2 + measure(value.slice(0, i));
}
