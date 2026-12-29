// Runs inside Figma (use_figma), with two lines put above it:
//   const DATE = "2026-12-28"; // the day the sheet is made
//   const ORDERS = [{ id: "pi_...", text: "Hello", size: "Large", shipping: 1000, created: 1797925297 }];
// shipping is what the buyer paid for it, in cents: 0 is click and collect. created is in epoch seconds.
const MM = 72 / 25.4; // the sheet is drawn at 72 px to the inch
const MAT = 12 * 72;
const CUT = 11.5 * 72; // the most a Cricut cuts on a 12 x 12 in mat
const EDGE = (MAT - CUT) / 2;
const GAP = 10 * MM;
const FONT = 25 * MM; // PRINT_W / 8 in public/js/order-shirt.js: 8em across a 20 cm print
const PAD = 60;
const MAX_WIDTH = 8 * FONT; // the site shrinks a wider word to fit the print, keeping the letters' shape, so this does too

for (const o of ORDERS) {
  if (!/^pi_\w+$/.test(o.id) || !o.size || !Number.isInteger(o.shipping) || !Number.isInteger(o.created) || !/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 ’?!@#$%^&*().,+=_`~:;"\/\\|<>[\]{}-]+$/.test(o.text ?? "")) throw new Error(`Bad order: ${JSON.stringify(o)}`);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// Figma has no time zones. Melbourne is UTC+11 from 2am on the first Sunday in October to the first in April, else UTC+10.
const melbourne = (epoch) => {
  const ms = epoch * 1000;
  const year = new Date(ms).getUTCFullYear();
  const change = (month) => Date.UTC(year, month, 1 + ((7 - new Date(Date.UTC(year, month, 1)).getUTCDay()) % 7), 2 - 10);
  return new Date(ms + (ms >= change(9) || ms < change(3) ? 11 : 10) * 3600000);
};
const monthPaid = (order) => {
  const paid = melbourne(order.created);
  return `${MONTHS[paid.getUTCMonth()]} ${paid.getUTCFullYear()}`;
};
// Sorts the month pages. Other pages come out as -1.
const monthNumber = (name) => {
  const [month, year] = name.split(" ");
  return MONTHS.includes(month) && Number(year) ? year * 12 + MONTHS.indexOf(month) : -1;
};

// An order already in the file is done. Delete its word (or its whole section) to cut it again.
const done = new Set();
for (const p of figma.root.children) {
  await p.loadAsync();
  for (const node of p.findAll((n) => / pi_\w+$/.test(n.name))) done.add(node.name.split(" ").at(-1));
}
const skipped = ORDERS.filter((o) => done.has(o.id)).map((o) => o.text);
const todo = ORDERS.filter((o) => !done.has(o.id));
if (!todo.length) return { skipped, sheets: [] };

const bold = { family: "Inter", style: "Bold" };
const regular = { family: "Inter", style: "Regular" };
await Promise.all([figma.loadFontAsync(bold), figma.loadFontAsync(regular)]);
const ink = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }];
const grey = [{ type: "SOLID", color: { r: 0.45, g: 0.45, b: 0.45 } }];
const label = (parent, characters, fontSize, fontName = regular, fills = ink) => {
  const t = figma.createText();
  t.fontName = fontName;
  t.fontSize = fontSize;
  t.characters = characters;
  t.fills = fills;
  parent.appendChild(t);
  return t;
};

// Deliveries are more urgent than click and collect.
const collect = (order) => order.shipping === 0;
const paidOn = (order) => {
  const paid = melbourne(order.created);
  return `${paid.getUTCDate()} ${MONTHS[paid.getUTCMonth()].slice(0, 3)}`;
};

const added = []; // to take back out if a check fails
const sheets = [];
try {
  // A page for each month orders were paid in, and on it a section per run, to the right of the ones before.
  const months = [...new Set(todo.map(monthPaid))].sort((a, b) => monthNumber(a) - monthNumber(b));
  for (const month of months) {
    let page = figma.root.children.find((p) => p.name === month);
    if (page?.children.some((n) => n.name === DATE)) throw new Error(`"${DATE}" is already on the ${month} page`);
    if (!page) {
      const next = figma.root.children.findIndex((p) => monthNumber(p.name) > monthNumber(month));
      page = figma.createPage();
      page.name = month;
      if (next >= 0) figma.root.insertChild(next, page);
      added.push(page);
    }
    await figma.setCurrentPageAsync(page);
    const startX = Math.max(-200, ...page.children.map((n) => n.x + n.width)) + 200;
    const run = figma.createSection();
    added.push(run);
    run.name = DATE;
    run.x = startX;
    run.y = 0;

    const orders = todo.filter((o) => monthPaid(o) === month);
    const words = orders.map((order) => {
      const text = label(run, order.text, FONT, bold);
      const fit = Math.min(1, MAX_WIDTH / text.width);
      // Union first: letters are drawn from overlapping shapes, and a cutter would cut the overlaps.
      const shape = figma.flatten([figma.union([text], run)], run);
      shape.fills = ink;
      shape.name = `${order.text} (${order.size}) ${order.id}`; // the ID is how later runs know it is done
      if (fit < 1) shape.resize(shape.width * fit, shape.height * fit);
      return { order, shape, w: shape.width, h: shape.height };
    }).sort((a, b) => collect(a.order) - collect(b.order) || b.w - a.w);

    // Deliveries first, then widest first, each into the first row with room.
    const rowHeight = Math.max(...words.map((w) => w.h));
    const rowsPerMat = Math.floor((CUT + GAP) / (rowHeight + GAP));
    const rows = [];
    for (const word of words) {
      let row = rows.find((r) => r.right + GAP + word.w <= CUT);
      if (!row) rows.push((row = { right: -GAP, words: [] }));
      word.x = row.right + GAP;
      row.right = word.x + word.w;
      row.words.push(word);
    }

    const mats = [];
    for (let i = 0; i < rows.length; i += rowsPerMat) {
      const n = mats.length + 1;
      const mat = figma.createFrame();
      mat.name = `Mat ${n}`;
      run.appendChild(mat);
      mat.resize(MAT, MAT);
      mat.x = PAD + (n - 1) * (MAT + 480);
      mat.y = PAD;
      mat.strokes = grey;

      const cut = figma.createFrame();
      cut.name = `Cut ${month} made ${DATE} mat ${n}`;
      mat.appendChild(cut);
      cut.resize(CUT, CUT);
      cut.x = cut.y = EDGE;
      cut.fills = []; // a fill would export as a square to cut
      cut.clipsContent = false;
      cut.exportSettings = [{ format: "SVG" }];

      const key = figma.createAutoLayout("VERTICAL", { name: `Key ${n}`, itemSpacing: 12 });
      run.appendChild(key);
      key.x = mat.x + MAT + 40;
      key.y = PAD;
      const placed = rows.slice(i, i + rowsPerMat).flatMap((row, r) => row.words.map((w) => ({ ...w, y: r * (rowHeight + GAP) })))
        .sort((a, b) => collect(a.order) - collect(b.order) || a.order.created - b.order.created);
      const left = Math.min(...placed.map((w) => w.x));
      const width = (Math.max(...placed.map((w) => w.x + w.w)) - left) / 72;
      label(key, `${month}, mat ${n}`, 24, bold);
      label(key, `Width in Design Space: ${width.toFixed(2)} in\nWords are already mirrored\nMade ${DATE}`, 16);
      placed.forEach((w, k) => {
        const later = collect(w.order);
        if (k === 0 || later !== collect(placed[k - 1].order)) {
          const count = placed.filter((p) => collect(p.order) === later).length;
          label(key, `${later ? "Click and collect" : "Deliver first"} (${count})`, 20, bold);
        }
        cut.appendChild(w.shape);
        w.shape.relativeTransform = [[-1, 0, w.x + w.w], [0, 1, w.y]]; // mirrored
        const number = label(mat, `${k + 1} ${later ? "collect" : "DELIVER"}`, 10, later ? regular : bold, later ? grey : ink); // on the mat, not in the cut
        number.x = EDGE + w.x;
        number.y = EDGE + w.y + w.h + 3;
        label(key, `${k + 1}. ${w.order.text}, ${w.order.size}, paid ${paidOn(w.order)}, ${w.order.id.slice(-6)}`, 16);
      });

      // Check what was drawn: every word inside the cut area, none touching.
      const boxes = cut.children.map((c) => ({ name: c.name, ...c.absoluteBoundingBox }));
      const area = cut.absoluteBoundingBox;
      boxes.forEach((a, j) => {
        if (a.x < area.x - 0.5 || a.y < area.y - 0.5 || a.x + a.width > area.x + CUT + 0.5 || a.y + a.height > area.y + CUT + 0.5)
          throw new Error(`${a.name} is outside the cut area`);
        for (const b of boxes.slice(j + 1)) {
          if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
            throw new Error(`${a.name} overlaps ${b.name}`);
        }
      });
      mats.push({ matId: mat.id, cutId: cut.id, keyId: key.id, widthIn: Number(width.toFixed(2)), words: boxes.map((b) => b.name) });
    }
    const drawn = mats.reduce((sum, m) => sum + m.words.length, 0);
    if (drawn !== orders.length) throw new Error(`Drew ${drawn} of ${orders.length} orders`);
    run.resizeWithoutConstraints(
      Math.max(...run.children.map((n) => n.x + n.width)) + PAD,
      Math.max(...run.children.map((n) => n.y + n.height)) + PAD,
    );
    sheets.push({ month, sectionId: run.id, mats });
  }
  return { skipped, sheets };
} catch (err) {
  // Leave the Orders file as it was.
  await figma.setCurrentPageAsync(figma.root.children[0]);
  for (const node of added.reverse()) node.remove();
  throw err;
}
