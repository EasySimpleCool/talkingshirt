# Zoom function: handoff notes

Branch: `zoom`. Checkpoint `649b45f` (Enter / mobile Done closes the keyboard). Nothing zoom-specific is built yet.

## Assets

- `public/assets/images/zoom-in.svg` and `zoom-out.svg` (24×24, fill `#424242`; the fill is irrelevant because IconText masks it).

## Existing pieces to reuse

- `public/css/components/icon-text.css`: icons render as a CSS mask coloured by `background-color`, so adding `.icon-text__icon--zoom-in` and `--zoom-out` is two modifier rules. The header's About toggle in `public/index.html` is the markup example.
- Shirt sizing lives in `public/css/landing.css` (`--tshirt-size`, `--chest-*` vars, desktop `@media (hover: hover) and (pointer: fine)` block).

## What the mockups specify

**Mobile**
1. Zoomed in: the shirt fills the stage, with "Type" / "Click & type" in the chest box.
2. Keyboard open: no zoom control.
3. Text typed and keyboard closed: "Zoom out" sits at the bottom of the stage.
4. Zoomed out: the whole shirt fits the width, and "Zoom in" sits below it.

**Desktop**
1. The chest box is capped at **800px** wide, so it starts big and bold.
2. Once text is typed, the footer and "Zoom out" appear.
3. Zoomed out, the whole shirt shrinks to fill that chest-box width.

**Colour concern (from the user):** on the black shirt the label would need to be light, and on white dark grey. Preferred: the label clears the shirt and uses one dark grey.

## Open questions (unanswered)

1. **Mobile label placement, when zoomed in** (there is no white area below the shirt):
   - a. A white strip above the footer: one dark-grey colour, and the shirt area gets slightly shorter.
   - b. Swap the colour per state: light on the shirt, dark grey on white.
   - c. Put it in the footer row.
2. **Desktop zoomed in:**
   - a. Chest box is `min(800px, today's height-based size)`.
   - b. Chest box is always 800px.
3. **Zoomed out, what fills the chest-box width:**
   - a. The visible shirt, sleeve to sleeve (matches the mockups).
   - b. The whole 900×900 image square.
4. **Transition:**
   - a. Animated scale around the chest text (none under reduced motion).
   - b. Instant swap.
5. **Colour token:** the dark grey needs an existing Output token (likely `--output-color-faint`). Confirm before use; don't invent one.

## Standing rules

- Output tokens only. If a token is missing, say so and wait for approval.
- Don't commit or push unless asked. Never commit `.claude/skills/` or `skills-lock.json`.
- The shirt canvas interaction is a documented exception to the layout system (see `.claude/CLAUDE.md`).
