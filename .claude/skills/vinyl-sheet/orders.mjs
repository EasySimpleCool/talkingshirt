// Which shirts are still open, kept as labels (metadata) on each Stripe payment.
//   node --env-file=.env .claude/skills/vinyl-sheet/orders.mjs                   lists the open orders
//   node --env-file=.env .claude/skills/vinyl-sheet/orders.mjs made pi_... ...   labels them with today's date
// Labels: Made, Fulfilled (sent or collected), Skip (never making it). "not-made" and so on takes one off.
// They can be typed by hand in Stripe too, so upper or lower case both count.
import Stripe from "stripe";

const OPENED = 1796043600; // 1 December 2026 in Melbourne. Orders before the shop opened were tests.
const stripe = new Stripe(process.env.STRIPE_ORDERS_KEY);
const [action, ...ids] = process.argv.slice(2);

if (action) {
  const [, not, label] = action.match(/^(not-)?(made|fulfilled|skip)$/) ?? [];
  if (!label || !ids.length) throw new Error("Usage: orders.mjs [not-]made|fulfilled|skip pi_...");
  const payments = await Promise.all(ids.map((id) => stripe.paymentIntents.retrieve(id)));
  // Check them all before changing any.
  for (const p of payments) {
    if (p.status !== "succeeded" || !(p.metadata.Text || p.metadata.custom_text)) throw new Error(`${p.id} is not a paid shirt`);
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(new Date());
  for (const p of payments) {
    const key = Object.keys(p.metadata).find((k) => k.toLowerCase() === label) ?? label[0].toUpperCase() + label.slice(1);
    const { metadata } = await stripe.paymentIntents.update(p.id, { metadata: { [key]: not ? "" : today } });
    console.log(p.id, JSON.stringify(metadata));
  }
} else {
  const open = [];
  for await (const p of stripe.paymentIntents.list({ created: { gte: OPENED }, limit: 100, expand: ["data.latest_charge"] })) {
    // The text was called custom_text until December 2026.
    const { custom_text, text = custom_text, size, made, fulfilled, skip } = Object.fromEntries(
      Object.entries(p.metadata).map(([key, value]) => [key.toLowerCase(), value]),
    );
    if (p.status !== "succeeded" || !text || fulfilled || skip || p.latest_charge.refunded) continue;
    open.push({
      id: p.id,
      text,
      size,
      shipping: p.amount_details?.shipping?.amount,
      created: p.latest_charge.created,
      made,
      partRefund: p.latest_charge.amount_refunded || undefined,
    });
  }
  // Deliveries first, then oldest first.
  open.sort((a, b) => (a.shipping === 0) - (b.shipping === 0) || a.created - b.created);
  for (const order of open) console.log(JSON.stringify(order));
  console.log(`${open.length} open`);
}
