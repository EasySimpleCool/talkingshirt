# TalkingShirt Design System

> Before any 3D shirt work, read `docs/3d-shirt-plan.md`. If the plan changes, update that file in the same commit.

## Token Architecture

A strict three-tier chain: **Input → Modify → Output**. Every token flows through all three tiers, never skipping.

- **Input** — primitives only: raw colours and numbers.
- **Modify** — the multidimensional middle layer holding all switchable sets (e.g. screen/display mode). Dark mode is planned to live here alongside them.
- **Output** — semantic tokens that reference Input and Modify via `var()` chains.

**Rules:**
- Components consume **Output tokens only**.
- Never reach into Input directly.
- Never hardcode raw values.

## Layout System

`section`, `container`, `box`, and `stack` are **layout primitives** governing arrangement only.

- Content components (e.g. `IconText`) **compose** these primitives but carry meaning — they never reimplement layout.
- **Sections own the spacing.** Never add padding, margin or an offset on a page or content class to fix spacing. If the primitives can't produce the layout, stop and ask before writing an override.
- Within the components group, layout primitives live in a dedicated **layout subgroup**, separate from content components.

## Exception: Custom Canvas Interaction

The t-shirt mockup, the scroll-to-shirt interaction, and the type-on-shirt behaviour are a **bespoke custom canvas interaction**. They rely on absolute positioning and hit-detection that the layout system was never designed to handle.

This is a **deliberate, documented exception — not a violation.** Do not refactor it to follow the layout system.

### States and moves (use these names)

| State | What it is |
|---|---|
| **Intro** | The typewriter, then the whole shirt fades in small and zooms in, before it can be used |
| **Prompt** | Zoomed in, "Tap", not focused. Touch only: desktop keeps the field focused until there's a word to preview, so it starts in Ready |
| **Ready** | Zoomed in and focused, nothing typed: the caret, the count and the hints (`HINTS` in `public/index.html`), example words typing and deleting until the user types |
| **Edit** | Zoomed in and focused, something typed |
| **Preview** | Zoomed out, with the header, footer and pencil (`.is-zoomed-out`) |

Moves: **Start** (Prompt → Ready), **Back** (Ready → Prompt), **Done** (Edit → Preview), **Change** (Preview → Edit). Typing or clearing switches Ready and Edit with no move. A word that is too short to order goes back to Prompt instead of Preview (desktop stays in Edit). The count shows all through Ready and Edit once the shirt has landed (`.is-editing`, set in `syncShirt`; never `:focus`, which switching windows drops), and the clear button once something is typed. The caret also needs the field active. On desktop the field can't be left until there's a word to preview (a press outside, Tab and Enter all keep it), and switching to another window and back is not a move. Nothing on the page is a Tab stop (every control has `tabindex="-1"`), Quincey's choice: give new controls the same.

Every move runs in three beats, the same in every browser: **keyboard, shirt, controls** (`keyboardSettled`, then `move` in `public/index.html`). `.is-moving` is on until the shirt lands; the old controls leave as it starts, the new ones enter when it ends. iOS only opens the keyboard inside the tap, so nothing can run before it.

### How the shirt moves (read before changing motion)

- Mode lives on `.stage`: `is-zoomed-out` means **preview** (a leftover name).
- `.tshirt-container` is anchored on the chest row with a fixed transform; only `width` and `top` animate, so the word travels a straight line. A transform that changes with the width bends the path into an arc.
- Size the preview shirt from viewport units, never from the live stage height (`cqh`): phones report the keyboard closing late, so the shirt shrinks far too small and then springs back.
- Durations and easing come from the `--output-motion-*` tokens (fast 150ms, base 300ms, slow 600ms). Fades use fast and linear.
- `:focus` matches before the focus handler runs, so rules that depend on the mode also test `:not(.is-zoomed-out)`.
- A hit-area ring must sit behind its input (`z-index: -1`), or clicks never reach the input.

## Where things are

- **Tokens** load from `public/css/tokens.css`, a pinned copy of `talkingshirt-tokens` (the commit is on its first line), before `main.css`. Never edit that file or the tokens repo by hand; flag a token problem instead. To move to a new commit: README, Tokens.
- **Icons** are `public/assets/images/*.svg`, exported from the Figma Library "↳ Icon" page, and `npm run icons` builds them into an inline sprite (`docs/icons.md`). Never take an icon from a mock's instance: the mock's pencil carried a 50% opacity the library icon doesn't have.
- **Ordering:** the form in `public/index.html` posts to `/api/create-checkout` (a rate-limited Netlify function). The weekly limit and pause switch are in `netlify/functions/_shared/orders.js`, counted from Stripe; preview them with `/?paid=7&limit=10` on `npm run dev`. Stripe is the only record of paid orders: the shirt text and size ride on each payment's metadata (there is no webhook or orders log; the `/vinyl-sheet` skill turns paid orders into a Figma cut sheet). Environment variables are listed in the README.
- **Diagram/motion visuals** live on the Figma "Motion choreography" page (file `Bt6SsalunRxMWEEfY1ptlg`). Reuse the `Block` component + `Diagram` variable modes (Yellow=Header, Blue=Main, Green=Footer, Red=Viewport) + `output/text/*` styles — don't hand-draw rectangles or hardcode fills. The "Diagram language — foundations" frame is the living reference; the mobile-keyboard solution is in `docs/mobile-keyboard-bugs.md`.
- **Parked:** Storybook, the Figma design audit and Code Connect are out of the repo (branch `parked/design-tooling`, `docs/future-enhancements.md`). Don't maintain or extend them unless asked.

## Testing

- `npm test` runs the unit tests, `npm run build:site` checks the icon sprite is up to date, and `npm run dev` serves `public/` (static only, no functions).
- Browser checks use the installed Playwright (chromium, webkit, firefox) against `npm run dev`. Headless can't reproduce a phone keyboard, caret rendering or how an animation feels, so say what wasn't verified on a real phone.
- Working-copy files mix CRLF and LF (`core.autocrlf`). Use the Edit tool: scripts that match multi-line strings fail silently on CRLF files, and Git Bash `grep` hides `\r`.