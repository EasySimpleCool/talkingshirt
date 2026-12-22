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
- Within the components group, layout primitives live in a dedicated **layout subgroup**, separate from content components.

## Exception: Custom Canvas Interaction

The t-shirt mockup, the scroll-to-shirt interaction, and the type-on-shirt behaviour are a **bespoke custom canvas interaction**. They rely on absolute positioning and hit-detection that the layout system was never designed to handle.

This is a **deliberate, documented exception — not a violation.** Do not refactor it to follow the layout system.

### How the shirt moves (read before changing motion)

- Mode lives on `.stage`: `is-zoomed-out` means **preview** (a leftover name), and `.is-zooming` is held for the zoom's duration.
- `.tshirt-container` is anchored on the chest row with a fixed transform; only `width` and `top` animate, so the word travels a straight line. A transform that changes with the width bends the path into an arc.
- Size the preview shirt from viewport units, never from the live stage height (`cqh`): phones report the keyboard closing late, so the shirt shrinks far too small and then springs back.
- Durations and easing come from the `--output-motion-*` tokens (fast 150ms, base 300ms, slow 600ms). Fades use fast and linear. Leaving edit runs in order in every browser: the keyboard closes (`keyboardGone`), the shirt zooms out, then the header, footer and pencil enter (`--zoom-wait`).
- `:focus` matches before the focus handler runs, so rules that depend on the mode also test `:not(.is-zoomed-out)`.
- A hit-area ring must sit behind its input (`z-index: -1`), or clicks never reach the input.

## Where things are

- **Tokens** load from `public/css/tokens.css`, a pinned copy of `talkingshirt-tokens` (the commit is on its first line), before `main.css`. Never edit that file or the tokens repo by hand; flag a token problem instead. To move to a new commit: README, Tokens.
- **Icons** are `public/assets/images/*.svg`, exported from the Figma Library "↳ Icon" page, and `npm run icons` builds them into an inline sprite (`docs/icons.md`). Never take an icon from a mock's instance: the mock's pencil carried a 50% opacity the library icon doesn't have.
- **Ordering:** the form in `public/index.html` posts to `/api/create-checkout` (a rate-limited Netlify function). The Stripe webhook appends each paid order to a GitHub-hosted log. Environment variables are listed in the README.
- **Parked:** Storybook, the Figma design audit and Code Connect are out of the repo (branch `parked/design-tooling`, `docs/future-enhancements.md`). Don't maintain or extend them unless asked.

## Testing

- `npm test` runs the unit tests, `npm run build:site` checks the icon sprite is up to date, and `npm run dev` serves `public/` (static only, no functions).
- Browser checks use the installed Playwright (chromium, webkit, firefox) against `npm run dev`. Headless can't reproduce a phone keyboard, caret rendering or how an animation feels, so say what wasn't verified on a real phone.
- Working-copy files mix CRLF and LF (`core.autocrlf`). Use the Edit tool: scripts that match multi-line strings fail silently on CRLF files, and Git Bash `grep` hides `\r`.