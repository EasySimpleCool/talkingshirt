# Future enhancements

## Design tooling (parked 2026-12-19)

The shop is in active development and moving fast, so the design tooling is out of the repo and out of the build until it's worth the upkeep. Nothing was lost: it all lives on the git branch **`parked/design-tooling`** (commit `e5ee7b4`, the state of `main` just before it was parked).

| Parked | What it was | Where it lives now |
|---|---|---|
| **Storybook** | A component gallery published at `/storybook/`, with stories and gallery-only copies of the production markup. Built on every deploy. | `.storybook/`, `stories/` |
| **Design audit** | A Python scanner that compares the Figma library with the code (colours, names, icons) and writes a drift report. `npm run design-audit`. | `design-audit/` |
| **Code Connect** | Figma Dev Mode snippets that map Figma components to code. `npm run code-connect:publish`. | `code-connect/`, `figma.config.json`, `tsconfig.json` |
| **Their docs** | How the Figma files, the component spec and Code Connect fit together. | `docs/code-connect.md`, `components.md`, `figma-component-spec.md`, `figma-files.md` |

Once they're deleted from `main` they exist only on that branch. The branch is local, but the same files are in `main`'s history at `e5ee7b4`, so on any machine `git checkout e5ee7b4 -- <paths>` works too.

### What changed on `main` to take it out

- `package.json`: removed the scripts `storybook`, `build-storybook`, `code-connect:publish` and `design-audit`; `build:site` now only runs `npm run icons -- --check`. Removed the dev dependencies listed below. `playwright` and `vitest` stay (the tests need vitest, and `playwright` is for browser checks).
- `vitest.config.js`: dropped the `storybook` test project, which ran the stories in a browser.
- `scripts/icons.mjs`: the icon sprite is no longer written into `.storybook/preview-body.html`.
- `netlify.toml`: removed the `/rebuild.html` to `/storybook/` redirect. The deploy no longer builds or publishes `/storybook/`, so old links to it now 404.
- `README.md` and `docs/icons.md`: removed the Storybook sections and references.
- Left alone on purpose: the `.gitignore` lines for Storybook and design-audit output, and `deno.lock` (it still lists the old dev dependencies and regenerates itself).

### Bringing it back

1. Pull the files from the branch:

   ```bash
   git checkout parked/design-tooling -- design-audit .storybook stories code-connect figma.config.json tsconfig.json docs/code-connect.md docs/components.md docs/figma-component-spec.md docs/figma-files.md
   ```

2. Put the scripts and dev dependencies back into `package.json`, then `npm install`. They are exactly these:

   ```json
   "scripts": {
     "storybook": "storybook dev -p 6006",
     "build-storybook": "storybook build -o storybook-static",
     "build:site": "npm run icons -- --check && STORYBOOK_BASE=/storybook/ npm run build-storybook && rm -rf public/storybook && cp -r storybook-static public/storybook",
     "code-connect:publish": "figma connect publish",
     "design-audit": "node design-audit/run.mjs"
   },
   "devDependencies": {
     "@figma/code-connect": "^1.3.12",
     "@chromatic-com/storybook": "^5.2.1",
     "@storybook/addon-a11y": "^10.4.1",
     "@storybook/addon-docs": "^10.4.1",
     "@storybook/addon-vitest": "^10.4.1",
     "@storybook/html-vite": "^10.4.1",
     "@vitest/browser-playwright": "^4.1.7",
     "@vitest/coverage-v8": "^4.1.7",
     "storybook": "^10.4.1"
   }
   ```

3. Restore the `storybook` test project: `git show parked/design-tooling:vitest.config.js`.
4. Add `".storybook/preview-body.html"` back to `TARGETS` in `scripts/icons.mjs`, then run `npm run icons`.
5. Restore the `/rebuild.html` redirect in `netlify.toml` if you want it: `git show parked/design-tooling:netlify.toml`.

### Before it's useful again

- **Tokens:** `.storybook/preview-head.html` on the branch still loads the tokens from the CDN. Point it at `/css/tokens.css`, which is what the site uses now.
- **Gallery copies have drifted:** `stories/templates/*.html` are hand copies of the production markup. They predate the edit/preview flow, the icon sprite (`ball`, `close`, `pencil`) and the checkout changes, so re-sync them with `public/index.html` first.
- **Design audit** needs Python and `design-audit/requirements.txt`, plus a `design-audit/.env` (copy `design-audit/.env.example`: `FIGMA_TOKEN` and the file keys). It compares `public/assets/images/*.svg` with the Figma Icon page, so run it once and reconcile before trusting the report.
- **Code Connect** publishing needs `FIGMA_ACCESS_TOKEN` for the work organisation. Its snippets pin their own token commit (`6989e79`), separate from the site's `d2af72a`.

### Worth bringing back when

A second person starts touching the UI, or the Figma library and the code start drifting again. Until then the site itself is the source of truth.
