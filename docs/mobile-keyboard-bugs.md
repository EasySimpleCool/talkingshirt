# Mobile keyboard bugs: handoff notes

Found while testing the zoom work on phones. Written before the keyboard pinning in `public/index.html` (`--vv-height` / `--vv-top`), and the Zoom button it mentions is gone; re-test each row on a phone before trusting this table.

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
