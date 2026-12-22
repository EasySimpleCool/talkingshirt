# Animation issues

Open animation problems, what's known about each, and the fixes considered. Read with
`docs/mobile-keyboard-bugs.md` (the keyboard model) and the "How the shirt moves" notes in `.claude/CLAUDE.md`.

## Firefox on iPhone: janky zoom-out when the field blurs

**Status:** white box explained and closed, not ours to fix (2026-12-22): Firefox paints it when its address bar is at
the bottom. Confirmed on the iPhone: with the bar at the top it's gone. Quincey tests on an iPhone, so "Firefox" here is Firefox for iOS
(`FxiOS` in the user agent). It runs on WebKit like Safari, not on Gecko, so Firefox for Android notes
don't apply to it.

### Cause of the white box, from Firefox's source (2026-12-22)

Read on the `main` branch of `mozilla-mobile/firefox-ios`; the App Store version may differ slightly.

- **Firefox paints it, not the page.** With the address bar at the bottom, `adjustBottomSearchBarForKeyboard()`
  (`BrowserViewController.swift`) adds a "keyboard spacer" as tall as the keyboard and shrinks the web view above
  it. `BaseAlphaStackView.applyTheme` fills it with Firefox's own theme colour. No page CSS or JS can reach it.
- **With the address bar at the top there is no spacer** (`shouldPushAboveKeyboardContainer` is false). Confirmed
  on the iPhone: with the bar at the top, the site looks perfect.
- **Why ozbargain.com.au can look see-through (inferred):** `updateToolbarTranslucency()` clears that background only
  when the toolbar is minimised by scrolling and the page is taller than the screen. Ours never scrolls.
- **Known and unfixed:** issue 17929 (`innerHeight` changes with the keyboard, open since 2023) and issue 11574
  (`svh` and `lvh` act like `dvh`, open since 2022).
- So the white box is not ours to fix. The order of the beats and `--page-height` still matter, as the page does shrink.

### Update 2026-12-22 (latest): every move waits for the keyboard (not yet tested on the phone)

- Start, Back, Done and Change (named in `.claude/CLAUDE.md`) now share one path: keyboard, shirt, controls.
- `keyboardGone` became `keyboardSettled` (opening too: 120 ms without a change, capped at 800 ms), and
  `.is-zooming` and `--zoom-wait` became `.is-moving`, which ends when the shirt's own transitions finish.
- **Known limit:** on a touch device with a hardware keyboard, nothing reports an opening, so Start and Change
  wait the full 800 ms.

### Update 2026-12-22 (later): wait for the keyboard, in every browser (extended above)

- The `FxiOS`-only hold (`754214f`) didn't fix it on the phone. Quincey asked for one approach with no Firefox
  special case, so the sniffing and `.kb-shrinks` are gone.
- **Order on leaving the field:** the keyboard closes, the shirt zooms out (600 ms), then the header, footer and
  pencil enter together. With no keyboard up (desktop) the first step is skipped.
- **The wait** is `keyboardGone` in `public/index.html`: back to the height from before the keyboard, or 120 ms
  without a change, capped at 800 ms. The word holds still during it. Focusing again cancels it.
- **The hold** (`--page-height`) now runs in every browser, from focus until `keyboardGone`.
- **The entrance** is `--zoom-wait` on `body` (`public/css/landing.css`), shared by the drawers, the space body
  reserves for them, and the pencil.
- **Known limit:** if no resize ever arrives, the zoom starts at 800 ms on whatever height the page has.
- **Still open:** whether Firefox shows the shirt under its keyboard. If not, compare a page that scrolls.

### Update 2026-12-22: hold the page height (superseded above)

- **New evidence.** On ozbargain.com.au in Firefox on the iPhone, the page shows through the keyboard and
  doesn't move when its search field gains or loses focus. Scrolled to the bottom of the page, it moves a bit.
  So Firefox can draw page under its keyboard, and "nothing a page does can fill it" below is wrong.
- **Revised cause (still inferred).** Heights such as `100%` shrink with the keyboard there, and our page is
  exactly one screen tall, so nothing is left under the keyboard. The white block predates `.kb-shrinks`: it was
  there with body at `100%` (`7f4ecac`).
- **Fix.** In `FxiOS` only, the script in `public/index.html` sets `--page-height` (px) on focus and removes it
  1 s after the blur. Body, the canvas and `--zoom-out-size` use it. `.kb-shrinks` is now Android Firefox only.
- **Checked in Playwright WebKit** (view shrunk 844 → 500 → 844). With the hold, the shirt goes straight to its
  358 px preview size. Without it, it aims for 244 px and grows to 358 px as the view returns, likely part of the jank.
- **If it still janks on the phone,** add fix 1 below (wait, then zoom).

### What shipped before that

- `7f4ecac`: `body` stays full height, so in Safari and Chrome the shirt carries on under the keyboard and
  shows through it. The inline script in `public/index.html` still writes `--vv-height` (the height above
  the keyboard). `--chest-y` on `.stage` (`public/css/landing.css`) uses it to keep the word, count and
  clear button in the middle of that area.
- `c3858fe`: Firefox (`/FxiOS|Android.*Firefox/`) gets `.kb-shrinks` on `<html>`. There `body` shrinks to
  `--vv-height` again and eases back on close (300 ms). This brought back the close animation, which had
  played in a part of the screen Firefox wasn't drawing yet. On the phone it's still janky.

### Symptoms (Firefox, iPhone)

- A white block under the keyboard as it moves. Safari and Chrome show the shirt there.
- Leaving the field (edit → preview) animates, but it's janky.

### Likely cause (unverified)

Safari keeps the layout viewport the same size and only shrinks the visual viewport. An app that hosts a
WebKit view, as Firefox does, can instead resize the web view's frame as its keyboard moves. WebKit then
lays the page out again on every frame of the keyboard animation. A Flutter app measured exactly this
jitter and fixed it by no longer resizing the frame (Usernode-Labs PR #605). It also explains the white
block: the space under a shrunk frame isn't page, so nothing a page does can fill it. Not confirmed in
Firefox's own code: I didn't find where its `BrowserViewController` sizes the web view.

On close, three things run at once while that frame grows step by step:

1. The zoom (`.tshirt-container` `width` and `top`, 600 ms) and the header and footer slides (body
   padding, 300 ms).
2. The `.kb-shrinks` body `height` ease (300 ms). Its target changes with every resize event, so it
   restarts again and again.
3. The WebGL canvas is `height: 100lvh`. In a resized frame `lvh` probably changes too, so the
   `ResizeObserver` in `order-shirt.js` resizes the renderer's buffer on every step. Unverified.

### Fixes considered

1. **Wait, then zoom (recommended; Quincey's idea).**
   - In Firefox only, the shirt stays zoomed in while the keyboard slides down.
   - `preview(true)` fires only once the page has stopped resizing, so the zoom and the drawers run on a
     page already at full size.
   - Sketch for `public/index.html`: a `keyboardGone()` promise.
     - Record `visualViewport.height` on `focus`.
     - On `blur`, resolve once the visual viewport hasn't fired `resize` for 120 ms and is back to that
       height.
     - Cap it at 800 ms, so a missed event never strands the user in edit.
     - Skip the preview if the field was focused again meanwhile (`document.activeElement === input`).
     - Gate it on `.kb-shrinks`. Chrome reports the close at once and Safari only at the end, so a shared
       wait just adds delay there.
   - Cost: about a 300 ms pause before the zoom.
   - Fits the parked "preview choreography" idea: zoom out, hold, then the chrome enters.
2. **Lighten each frame.**
   - Size the canvas once (not from the live height), and let `body` follow Firefox's resize directly
     instead of easing on top of it.
   - Less lag, but WebKit still lays the page out on every frame, so some jank may stay.
3. **Snap in Firefox.**
   - No transitions under `.kb-shrinks`, so the keyboard is the only thing moving.
   - Never janky, but Firefox loses the zoom animation.

### Timing pitfalls (for the wait)

- On iOS the visual viewport may only update at the end of the keyboard's animation (WebKit bug 259902),
  and the resize event can fire before `visualViewport.height` has the new value. Read it on the next
  frame.
- On iOS 26, `visualViewport.offsetTop` and `height` may not fully reset after the keyboard closes (Apple
  forum thread 800125). So detect "keyboard gone" with a quiet period plus a cap, not only "height back to
  full".

### Verifying

- Headless can't show a real keyboard.
- To fake Firefox's frame resize: Playwright WebKit with an FxiOS user agent (e.g.
  `... AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15`). After the
  blur, grow the viewport with `page.setViewportSize` in steps (500 → 844 px).
- For the wait, check three things:
  - `.is-zoomed-out` appears only after the last step plus 120 ms.
  - A refocus cancels it.
  - With no resize events at all, the preview still fires at 800 ms.
- Then test on the iPhone in Firefox, and check that Safari and Chrome haven't changed.

### Sources

- [firefox-ios: BrowserViewController.swift](https://github.com/mozilla-mobile/firefox-ios/blob/main/firefox-ios/Client/Frontend/Browser/BrowserViewController/Views/BrowserViewController.swift)
- [firefox-ios: BaseAlphaStackView.swift](https://github.com/mozilla-mobile/firefox-ios/blob/main/firefox-ios/Client/Frontend/Components/BaseAlphaStackView.swift)
- [firefox-ios issue #17929: innerHeight changes with the keyboard](https://github.com/mozilla-mobile/firefox-ios/issues/17929)
- [firefox-ios issue #11574: viewport units](https://github.com/mozilla-mobile/firefox-ios/issues/11574)
- [Usernode-Labs PR #605: let WebKit make room for the keyboard instead of resizing the web view](https://github.com/Usernode-Labs/flutter-mobile-app/pull/605)
- [WKWebView gotchas on iOS](https://takazudomodular.com/pj/zudo-tauri/docs/mobile/wkwebview-gotchas/)
- [WebKit bug 259902](https://bugs.webkit.org/show_bug.cgi?id=259902)
- [Apple forum: visualViewport not reset after keyboard dismissal on iOS 26](https://developer.apple.com/forums/thread/800125)
- [firefox-ios issue #36579: empty keyboard accessory bar on iPad, iOS 26](https://github.com/mozilla-mobile/firefox-ios/issues/36579)
- [Mozilla bug 1191767: don't manually handle keyboard overlap with WKWebView](https://bugzilla.mozilla.org/show_bug.cgi?id=1191767)
- [Mozilla bug 1916002: Firefox for Android defaults to resizes-visual](https://bugzilla.mozilla.org/show_bug.cgi?id=1916002)
- [Handling the mobile keyboard with visualViewport](https://www.observerviewport.com/core-observer-fundamentals-browser-apis/visual-viewport-and-mobile-viewport-units/handling-the-mobile-virtual-keyboard-with-visualviewport/)
- [WebKit standards position #65](https://github.com/WebKit/standards-positions/issues/65)
