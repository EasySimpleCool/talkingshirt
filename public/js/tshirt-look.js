// How the shirt looks, from the design tokens (docs/3d-shirt.md). The CLO file gives the shape, and
// the material's roughness and specular; the colour and the sheen come from the "tshirt" token set,
// so the shirt's colour is changed in the tokens, not in CLO. Browser only.
//
// shortcut: no fallback colour. A missing token throws, naming it, so a stale tokens.css shows up
// at once instead of as a wrong-looking shirt. Add the token to talkingshirt-tokens and re-pin
// public/css/tokens.css (README, Tokens).

const TOKENS = {
  body: "--output-color-tshirt-body", // the cloth
  sheen: "--output-color-tshirt-sheen", // light catching the cloth's fuzz at grazing angles
};

let probe;

// A token's colour as the browser resolves it. Tokens are var() chains, so let the browser resolve one
// on a probe element rather than parsing the CSS.
export function token(name) {
  if (!getComputedStyle(document.documentElement).getPropertyValue(name).trim()) {
    throw new Error(`Missing design token ${name}. Add it to talkingshirt-tokens and re-pin public/css/tokens.css (README, Tokens).`);
  }
  probe ??= document.body.appendChild(document.createElement("i"));
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}

// Sets the colour and sheen of the shirt's material (the one in the GLB, shared by every piece).
export function dressShirt(material) {
  material.color.set(token(TOKENS.body));
  Object.assign(material, { sheen: 0.5, sheenRoughness: 0.5 });
  material.sheenColor.set(token(TOKENS.sheen));
}
