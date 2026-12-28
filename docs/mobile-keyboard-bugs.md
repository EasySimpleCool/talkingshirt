# Mobile keyboard bugs: handoff notes

Found while testing the zoom work on phones. Written before the keyboard pinning in `public/index.html` (`--vv-height` / `--vv-top`), and the Zoom button it mentions is gone; re-test each row on a phone before trusting this table.

## Shipped solution (now live)

The proposed fix below shipped — the page is pinned to the visual viewport, so the keyboard
covers it the same way in every browser and the content follows the visible area instead of being
scrolled away. Visualised on the Figma "Motion choreography" page ("Viewport · mobile keyboard" panel).

- **One keyboard model.** `interactive-widget=resizes-visual` in the viewport meta (`public/index.html`):
  Chrome and Firefox cover the page with the keyboard like Safari, instead of each shrinking it its own way.
- **Body pinned to the visible area.** A small script (`public/index.html`) reads `visualViewport.height` /
  `offsetTop` (minus `navigator.virtualKeyboard.boundingRect.height` where available) on the visual
  viewport's `resize` + `scroll` events and writes `--vv-height` / `--vv-top`. `body` is one
  `position: fixed` block with `height: var(--vv-height)` and `transform: translateY(var(--vv-top))`
  (`public/css/landing.css`). That transform also makes `body` the containing block for the fixed header,
  footer and About panel. Replaces `body { min-height: 100vh }` and the body padding.
- **Chrome/Edge.** `navigator.virtualKeyboard.overlaysContent = true` + a `geometrychange` listener: the
  keyboard overlays without moving the page and reports its height as it slides, so the CSS height
  transition runs alongside it instead of after a scroll jump.
- **Safari close-snap.** Safari reports the close only once the keyboard has gone, so a `focusout` handler
  grows `--vv-height` back to full immediately. Height only — `--vv-top` keeps tracking the browser, so a
  still-shifted view doesn't throw the header off screen.
- **Eased height, instant top.** `body` transitions `height` (`--output-motion-duration-base`, 300 ms,
  ease-out) so open and close both ease; the **transform is deliberately not transitioned** — following the
  browser's instant shift late is what made the header jump. `overscroll-behavior: none` + `overflow: hidden`
  on `html`/`body` kill rubber-banding and pull-to-refresh.
- **Pinning pauses while pinch-zoomed** (`zoomed()` guard) so `body` doesn't shrink to the zoomed area.

**Rule that stays:** the shirt is sized from viewport units, never the live stage height — desktop
`--chest-box` from `100vh`, mobile `--zoom-out-size` from `100svh`. `svh` ignores the keyboard, so the shirt
doesn't chase it or the still-sliding footer. (Sizing from `cqh` makes it shrink mid-close then spring back.)

The problem notes and per-browser symptoms below are kept for history; re-test on a real phone before
trusting any row.

## Bugs

| Browser | What happens when the chest input is focused |
|---|---|
| **Chrome (Android)** | The keyboard pushes the header completely out of view. This should never happen. |
| **Firefox (Android)** | A strip of white space shows at the bottom of the page as the keyboard slides in. |
| **Safari (iOS)** | A large scrollable area appears while the input is focused. |
| **All** | Opening the keyboard slides smoothly, but closing it snaps: the page jumps back to full height in one step. |

## Likely cause

These are working explanations from the code and known browser behaviour. They aren't confirmed on the devices.

Mobile browsers have two viewports:

- the **layout viewport**, which `position: fixed` and `vh` attach to;
- the **visual viewport**, which is what's actually visible on screen.

The page is sized and positioned against the layout viewport, but each browser makes the two disagree in its own way when the keyboard opens:

- **Safari** ignores `interactive-widget=resizes-content` (caniuse lists no support through iOS 26.5). The keyboard covers the page, and Safari moves the visible area so the input stays in view. `overflow: hidden` on `html`/`body` doesn't stop that movement, so you get the scrollable area.
- **Chrome** honours `resizes-content` and shrinks the page. But `body { min-height: 100vh }` (`public/css/landing.css`) probably keeps the body at full height, so Chrome scrolls the visible area to show the input, and the fixed header moves out of view with it.
- **Firefox** resolves `100vh` slightly differently than Chrome, so the page height and the visible height don't match, which leaves the white space.
- **Close snap:** the browser shifts the visible area or resizes the page in one step after the keyboard has gone, and nothing on our side eases that change.

The header is already `position: fixed` (`public/css/components/header.css`), and `html`/`body` are already `overflow: hidden`. Fixing the header more firmly won't help, because the browser moves the whole visible area away from it.

## Proposed fix

Size the page to the visible area, the same way in every browser:

1. **Use the same keyboard model everywhere.** Change the viewport meta to the default `interactive-widget=resizes-visual`, so Chrome and Firefox also cover the page with the keyboard instead of shrinking it, like Safari.
2. **Pin the page to what's visible.** JS reads `visualViewport.height` and `offsetTop` on its `resize` and `scroll` events and writes them to two CSS variables. The page (header, stage, footer) becomes one `position: fixed` block whose top and height follow those variables, replacing `body { min-height: 100vh }` and the body padding.
3. **Stop overscroll.** Add `overscroll-behavior: none` on `html`/`body` to stop rubber-banding and pull-to-refresh at the edges.
4. **Animate the height.** Add a CSS transition on the page's height so opening and closing both ease. iOS may not report the keyboard's movement frame by frame, so this smooths the jump rather than tracking the keyboard exactly.

## Risks

- **Desktop:** it should be unaffected, since the visible area there is just the window.
- **Shirt sizing:** the desktop shirt reads `100vh` and the mobile preview size reads `100svh`, neither the live stage height, so the shirt doesn't chase the keyboard or the footer. Check that both still behave.
- **Device testing:** a real keyboard can't be reproduced in browser emulation, so this needs testing on all three phones. Expect one or two tweaks, most likely Safari moving the visible area right after the input is tapped.
- **Future Safari support:** WebKit committed `resizes-content` support on 2026-07-31; the release isn't known. When it ships, check whether step 1 still makes sense.

## References

- [caniuse: interactive-widget=resizes-content](https://caniuse.com/mdn-html_elements_meta_name_viewport_interactive-widget_resizes-content)
- [WebKit bug: implement resizes-content](https://bugs.webkit.org/show_bug.cgi?id=319903)
- [Handling the mobile keyboard with visualViewport](https://www.observerviewport.com/core-observer-fundamentals-browser-apis/visual-viewport-and-mobile-viewport-units/handling-the-mobile-virtual-keyboard-with-visualviewport/)
- [iOS Safari keyboard and position: fixed](https://wingo-ui.com/blog/ios-safari-keyboard-position-fixed)
