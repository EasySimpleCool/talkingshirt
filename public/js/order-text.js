// Pure helpers for the shirt's drawn word and its camera, kept free of the three.js import so the tests
// can run them in Node (order-shirt.js does the drawing). See scripts/order-shirt.test.js.

// The camera's view offset when the canvas shows only part of the shirt. The camera frames the whole shirt
// in a square with the chest at its centre; `frame` is where the page wants that square (the chest row
// `chestFromTop` of the way down it) and `canvas` is the box actually drawn, both as page rects in CSS px.
// Returns the arguments for three's camera.setViewOffset, so the canvas draws just its own window of the
// shirt, at its own resolution, wherever the frame goes.
export function viewOffset(frame, canvas, chestFromTop) {
  const side = frame.width;
  return [side, side, canvas.x - frame.x, canvas.y - frame.y + (0.5 - chestFromTop) * side, canvas.width, canvas.height];
}

// Turning the shirt by dragging it. MAX_TURN is 45° either way: a 90° cone from the chest toward the
// viewer, so the back (which has nothing on it) never shows. TURN_GRIP is the radius the drag turns
// about, as a fraction of the shirt square's width: about the shirt's half-width, so the cloth roughly
// follows the finger.
export const MAX_TURN = Math.PI / 4;
const TURN_GRIP = 0.275;

// The angle (radians, + turns the front toward the right) the shirt should head for after its current
// goal is dragged `dxPx` sideways, with the shirt square `frameWidth` px wide on screen.
export function turnGoal(goal, dxPx, frameWidth) {
  return Math.max(-MAX_TURN, Math.min(MAX_TURN, goal + dxPx / (TURN_GRIP * frameWidth)));
}

// One frame of a critically damped spring pulling `x` (moving at `v`) toward `goal`: the fastest approach
// that doesn't overshoot, and unlike an ease it starts and stops without a jolt, which matters because
// loose cloth inherits any sudden change in the turn. Solved exactly, so it is stable at any frame time.
// `rate` is per second; the lag behind a steadily moving goal is 2 / rate. Returns the new [x, v].
export function springTo(x, v, goal, rate, dt) {
  const c1 = x - goal, c2 = v + rate * c1, e = Math.exp(-rate * dt);
  return [goal + (c1 + c2 * dt) * e, (c2 - rate * (c1 + c2 * dt)) * e];
}

// The caret x within the text canvas: the word is centred, so start at its left edge and advance by the
// width of the text before the caret. `measure` is a width function (ctx.measureText(s).width). shortcut:
// a word wider than the canvas is squeezed by fillText's maxWidth but measured unsqueezed, so the caret
// drifts on an over-long word; widen the canvas if the character limit grows.
export function caretX(measure, value, caretIndex, width) {
  const i = Math.max(0, Math.min(caretIndex, value.length));
  return (width - measure(value)) / 2 + measure(value.slice(0, i));
}
