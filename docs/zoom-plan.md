# Zoom function: handoff notes

Branch: `zoom`. Built (uncommitted): `.zoom-toggle` in `public/index.html`, sizing and toggle styles in `public/css/landing.css`, colour variable in `public/css/components/icon-text.css`, zoom icons in the inline sprite (`docs/icons.md`).

Figma: file `Bt6SsalunRxMWEEfY1ptlg` ("Designs"). Mobile section `2258:4427`, desktop section `2261:4734`.

## Assets

- `public/assets/images/zoom-in.svg` and `zoom-out.svg` (24×24, fill `#424242`; `npm run icons` swaps the fill for `currentColor` when it builds the sprite).

## The control is an IconText

In Figma the zoom control is an instance of IconText, so in code it is the same IconText markup as the header's About toggle (`public/index.html`): `.icon-text` with `data-row data-gap="2xs"`, a `.icon-text__label.type-small`, then an inline-SVG `.icon-text__icon`. No new component is needed. The only additions are:

- `zoom-in` and `zoom-out` in the `ICONS` list in `scripts/icons.mjs`, drawn as `<use href="#icon-zoom-in" />` / `#icon-zoom-out`.
- A colour variant for use on the shirt (see Colour). IconText currently hard-wires `--output-color-fg` on both the label and the icon.

## Decided

| | Mobile (390 wide) | Desktop (1920×1080) |
|---|---|---|
| Zoomed in, print box | 80% of width (today's `364vw`, unchanged) | 800px (shirt drawn 3667px, 22% ≈ 807) |
| Zoomed out | whole 900×900 image square fills the width | whole image square in an 800×800 `max-w` frame |
| Label on the shirt (zoomed in) | `--output-color-on-accent` (#fff) | same |
| Label on white (zoomed out) | `--output-color-fg` (#424242) | same |

- **Label type:** `output/text/small` (`.type-small`), with a 4px gap (`data-gap="2xs"`) and a 24px icon.
- **Label position:** centred horizontally, 24px above the stage bottom in every state. Use the Output token `--output-number-static-24`.
- **Zoomed out:** the label sits directly under the image square.
- **When shown:** only after the intro, once there is text and the keyboard is closed. With the keyboard open and text typed, the footer shows above the keyboard but there is no zoom control (mobile frame 3).
- **Transition:** animated scale around the chest text, using the existing `--motion-*` tokens. None under `prefers-reduced-motion`.
- **Print box vertical position:** the chest line sits about at the stage's vertical centre in every zoomed-in frame.

- **800px is a cap.** On desktop, `--chest-box` is `min(800px, …)` against the viewport height (stage with the footer in) and width, leaving room for the label. The zoomed-out square uses the same value.
- **IconText colour.** IconText reads `--icon-text-color` (default `--output-color-fg`), and `.icon-text--on-accent` sets it to `--output-color-on-accent`.
- **Chest font** is `2.75cqw` of the shirt (print box = 8em), so it scales with the zoom. This replaces the mobile `clamp(28px, 10vw, 72px)`. The result is the same between 280px and 720px wide; touch screens wider than 720px (tablets) now get proportionally bigger text.
- **Desktop shirt position** is now centred on the chest line like mobile (it was pinned to the stage top).

## Follow-ups

- The 900×900 `tshirt.png` is shown up to about 3600px wide on desktop when zoomed in, so it looks soft. It needs a larger asset.
- 800px has no token (the Input number scale stops at 160). It's kept as canvas geometry next to `364vw` and `0.22`.

## Token notes

- `--output-number-static-24` is Output → Input directly, with no Modify step. It's a static value so this is probably intended, but it's the same pattern as the `comp-section-lg-v-pad` issue. Flag it; don't edit `talkingshirt-tokens`.

## Standing rules

- Output tokens only. If a token is missing, say so and wait for approval.
- Don't commit or push unless asked. Never commit `.claude/skills/` or `skills-lock.json`.
- The shirt canvas interaction is a documented exception to the layout system (see `.claude/CLAUDE.md`).
