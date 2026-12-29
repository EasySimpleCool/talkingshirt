---
name: vinyl-sheet
description: Turn new paid TalkingShirt orders into a vinyl cut sheet, and keep track of which shirts are made, sent or collected. Reads the orders from Stripe and lays them out in Figma, mirrored, on a 12 x 12 in mat. Saves the SVG to cut only when asked. Use for "make the vinyl sheet", "set up the vinyl file", "gang sheet", "what do I need to cut", "save the cut file", "what's still open", "X is made", "X was sent", "X was collected", "skip X", or /vinyl-sheet.
---

# Vinyl sheet

Needs the Figma connector, and `STRIPE_ORDERS_KEY` in `.env` (a Stripe key limited to PaymentIntents: Write). Never print the key. Every sheet goes in the owner's **Orders** file, `e1o5gCBuy884FuJSLS8iRT` (https://www.figma.com/design/e1o5gCBuy884FuJSLS8iRT/Orders). It has a page for each month orders were paid in ("December 2026"), which the script creates when it is needed, and on it a section per run, named by the date it was made. An order always goes on the page of the month it was paid, so a run that covers two months makes two sheets. Never create another Figma file. If this one can't be opened, stop and say so. Leave everything else in it alone: the Template and To cut pages are old and are not a spec. An order counts as laid out when its word is in that file, and as finished when Stripe says so (Statuses, below).

## 1. Read the open orders

Run from the repo root:

```
node --env-file=.env .claude/skills/vinyl-sheet/orders.mjs
```

It prints one line per open order: paid since the shop opened on 1 December 2026, not fully refunded, and not labelled `Fulfilled` or `Skip`. Use this, not the Stripe connector, which returns buyers' addresses and card details. `shipping` is in cents: 0 is click and collect, anything else is delivery. If it is missing, stop and say so: do not guess. Copy the text exactly, typos and capitals included: it is what the buyer saw. Keep the backslashes it prints in front of `"` and `\`: they belong in the script's string, not on the shirt.

A `partRefund` order still gets cut; mention it, and if it is the whole shipping amount, ask whether the order is now a pickup.

## 2. Draw the sheet

Load the `figma-use` skill, then call Figma's `create_session` on the file.

Run [sheet.js](sheet.js) with `use_figma`, unchanged, with these two lines above it:

```js
const DATE = "YYYY-MM-DD"; // today in Melbourne; add " b" if that section exists
const ORDERS = [{ id: "pi_...", text: "...", size: "...", shipping: 1000, created: 1797925297 }];
```

Pass every order from step 1 that has no `made` date. Deliveries are packed first and tagged DELIVER on the mat; the key lists them above click and collect, oldest first. The script skips the ones already in the file, checks that nothing overlaps or leaves the cut area, and if it does, removes what it added and throws. If `sheets` comes back empty there is nothing new to cut: say so and go to the open list in step 3.

Take one screenshot of each `matId` and compare the words with Stripe's.

## 3. Hand over

Don't download or save anything. Reply with the link to each new section (`?node-id=` and its `sectionId`, with a dash for the colon), a table for each month (number, word, size, deliver or collect, date paid) with deliveries first, and anything part refunded. Every time, even with nothing new to cut, also list what is still open: to make (deliveries first), made but not sent, made and waiting to be collected. Then what is left to do: get the cut file, by exporting the "Cut ..." frame in Figma (it is already set to SVG) or by asking you to save it, open it in the cutter's software, check the width matches the key, and cut with Mirror off, because the words are already mirrored.

## Saving the cut file, only when asked

Never as part of a normal run: the owner turned that off on 2026-12-28. When they ask for the file, do this for each mat they want:

1. Call Figma's `download_assets` with the `cutId` and `defaultFormat: "svg"`.
2. Run `node .claude/skills/vinyl-sheet/save.mjs <words on that mat> <every svgAssets url>`. It writes `Cut <month> made <date> mat <n>.svg` to Downloads.

Never use the `export` url: it includes the page background and the mat's edge, which would be cut. The script refuses anything that isn't letters, and a wrong word count. If it fails, say so; don't work around it.

## Statuses

They are labels (metadata) on the payment in Stripe, each holding the date it was set.

| The owner says | Label |
|---|---|
| "X is made" | `Made` |
| "X was sent", "X was collected" | `Fulfilled` |
| "skip X" | `Skip` |

1. List the open orders (step 1) and find the one they mean. If two match, ask which.
2. `node --env-file=.env .claude/skills/vinyl-sheet/orders.mjs made pi_...` (several IDs are fine). `not-made`, `not-fulfilled` and `not-skip` undo it.

Only set a label the owner has told you about: a sheet being drawn or saved doesn't mean the shirt is made. If an order is skipped or refunded while its word is on a sheet that isn't cut yet, take the word off that sheet, and say so if a cut file with it was already saved.

## Changing it

- **Cut one again:** delete its word (or the whole section) in Figma, then run this. If it is labelled `Made`, take that off first with `not-made`.
- **Sizes:** the mat, gap and font size are at the top of `sheet.js`. The font size matches the print on the site's 3D shirt (`PRINT_W` in `public/js/order-shirt.js`), so change both or neither.
