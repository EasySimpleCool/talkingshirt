# Icons

How icons are built, drawn and changed. The icon set is the Figma **Library** file, page **↳ Icon**
([open](https://www.figma.com/design/PusPmQilWCtdXjIiNIxeKn/Library?node-id=284-18)).

## How it works

- **Source files:** `public/assets/images/<name>.svg`, exported from Figma, one per icon.
- **Sprite:** `npm run icons` turns those files into one hidden `<svg>` of `<symbol>`s and writes it between the
  `icons:start` / `icons:end` markers in `public/index.html` and `public/success.html`.
  Don't edit between the markers by hand.
- **Drawing an icon:** `<svg class="icon-text__icon" aria-hidden="true"><use href="#icon-ball" /></svg>`.
  The id is `icon-` plus the file name. IconText sets the size (`--comp-nav-icon-size`) and the colour
  (`--icon-text-color`, default `--output-color-fg`).
- **Favicon:** `public/favicon.svg` is the Library `shirt` icon, and `public/apple-touch-icon.png` is the same shirt on white
  at 180×180 (iPhone home screen). They are separate from the sprite: change both by hand.
- **Safety net:** the Netlify build runs `npm run icons -- --check` and fails if a sprite is out of date.

## Why an inline sprite

| Option | Verdict |
|---|---|
| **Inline sprite** (what we use) | Draws with the page: no extra request, no image decode, so it can't arrive late or repaint on its own. Colour is plain CSS. One copy of the path data per page. |
| Inline `<svg>` per use | Same drawing, but the path data is repeated at every use. Fine for 1–3 icons. |
| External sprite file | Cached, but loads after the page (icons pop in) and only works same-origin. |
| CSS `mask-image` (what we had) | One colour only, one extra file per icon, and a fragile paint path. It was the main suspect for the ball icon flashing on phones. |
| `<img src="icon.svg">` | Can't be recoloured by CSS. |
| Icon font | Blurry, flashes missing glyphs, poor accessibility. Avoid. |

## Exporting from Figma

`npm run icons` rejects an export that breaks these rules, with a message saying which one.

1. **24×24, one colour, outlined.** No strokes, text, masks, gradients or effects. Outline strokes and flatten
   shapes into a single compound path first.
2. **Export the 24×24 icon frame, not the bare vector.** Exporting just the vector crops it to the glyph
   (an arrow came out 10×16 instead of 24×24) and loses the shared padding, so icons stop lining up.
3. **Turn the component's background fill off.** The library components have a grey `#E5E5E5` fill, which exports
   as a full-size `<rect>`.
4. **The export colour doesn't matter.** Ours are `#424242`; the script swaps every fill for `currentColor`.
   Layer names become `id`s in the export; the script strips them so they can't clash on the page.

## Add or change an icon

1. Draw it as a 24×24 component on the **↳ Icon** page, named like the file (`pencil`).
2. Export it (rules above) to `public/assets/images/<name>.svg`.
3. New icon only: add the name to `ICONS` in `scripts/icons.mjs`.
4. Run `npm run icons`.
5. Use it: `<svg class="icon-text__icon" aria-hidden="true"><use href="#icon-<name>" /></svg>`.
6. Commit the SVG, the script change and the regenerated HTML.

Changing an existing icon is steps 2, 4 and 6.

## Using icons

- **Size:** set `width` and `height` on the `<svg>`; the symbol scales to it. Don't resize the file.
- **Colour:** set `color` on the `<svg>` or any ancestor. Paths use `currentColor`.
- **Accessibility:** a decorative icon beside a text label gets `aria-hidden="true"`, as above. For an icon-only
  button, put `aria-label` on the button and keep the icon `aria-hidden`.

## Limits

- One colour per icon. A two-tone icon would need a different approach.
- The script checks for what Figma actually emits; it isn't a full SVG parser.
- The logo (`Logo.svg`) is not an icon: it is 148×30 and still drawn as a CSS mask in `header.css`. If it ever
  flashes, give it its own inline `<svg>`.
