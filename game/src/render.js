// Emberfall Duels — DOM builders for cards, units and heroes.
// Cards are drawn entirely with CSS and unicode glyphs: a suit-coloured
// frame, a big art glyph over a radial "painting", cost gem top-left,
// attack/health badges in the corners, keyword chips under the art.

import { CARD_BY_ID, SUITS } from "./cards.js";

export function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const KW_LABEL = {
  guard: "Guard", swift: "Swift", ward: "Ward",
  venom: "Venom", drain: "Drain", thorns: "Thorns",
};

export function cardElement(defId, { playable = false, selected = false, dimmed = false } = {}) {
  const def = CARD_BY_ID[defId];
  const suit = SUITS[def.suit];
  const card = el("div", `card suit-${def.suit}${playable ? " playable" : ""}${selected ? " selected" : ""}${dimmed ? " dimmed" : ""}`);
  card.style.setProperty("--hue", suit.hue);
  card.dataset.defId = defId;
  card.title = `${def.name} — ${def.text}`;

  const cost = el("div", "cost", String(def.cost));
  const name = el("div", "card-name", def.name);
  const art = el("div", "card-art");
  art.append(el("span", "art-glyph", def.art), el("span", "art-suit", suit.glyph));
  const kind = el("div", "card-kind", `${suit.glyph} ${suit.label} ${def.type === "unit" ? "unit" : "spell"}`);
  const text = el("div", "card-text", def.text);
  card.append(cost, name, art, kind, text);
  if (def.type === "unit") {
    card.append(el("div", "badge atk", String(def.atk)), el("div", "badge hp", String(def.hp)));
  }
  return card;
}

export function unitElement(unit, { ready = false, selected = false, targetable = false, foe = false } = {}) {
  const def = CARD_BY_ID[unit.defId];
  const suit = SUITS[def.suit];
  const node = el("div",
    `unit suit-${def.suit}${ready ? " ready" : ""}${selected ? " selected" : ""}` +
    `${targetable ? " targetable" : ""}${foe ? " foe" : ""}${unit.exhausted ? " spent" : ""}`);
  node.style.setProperty("--hue", suit.hue);
  node.dataset.uid = unit.uid;
  node.title = `${def.name} — ${def.text}`;

  const art = el("div", "unit-art");
  art.append(el("span", "art-glyph", def.art));
  if (unit.kw.includes("ward") && !unit.wardUsed) art.append(el("span", "ward-ring", "◎"));
  const name = el("div", "unit-name", def.name);
  const chips = el("div", "chips");
  for (const kw of unit.kw) chips.append(el("span", `chip kw-${kw}`, KW_LABEL[kw]));
  const atk = el("div", `badge atk${unit.atk > def.atk ? " boosted" : ""}`, String(unit.atk));
  const hp = el("div", `badge hp${unit.hp < unit.maxHp ? " hurt" : ""}${unit.maxHp > def.hp ? " boosted" : ""}`, String(unit.hp));
  node.append(art, name, chips, atk, hp);
  return node;
}

export function cardBackElement() {
  const back = el("div", "card-back");
  back.append(el("span", "back-flame", "◆"), el("span", "back-ring", "✦"));
  return back;
}

export function heroElement({ face, name, hp, maxHp, ember, maxEmber, deckCount, handCount, side, targetable }) {
  const node = el("div", `hero hero-${side}${targetable ? " targetable" : ""}`);
  node.dataset.side = side;
  const portrait = el("div", "portrait", face);
  const hpBadge = el("div", `hero-hp${hp <= 8 ? " low" : ""}`, `♥ ${hp}`);
  portrait.append(hpBadge);
  const info = el("div", "hero-info");
  info.append(el("div", "hero-name", name));
  const embers = el("div", "embers");
  for (let i = 0; i < Math.max(maxEmber, 1); i++)
    embers.append(el("span", `ember${i < ember ? " lit" : ""}`, "◆"));
  embers.append(el("span", "ember-count", `${ember}/${maxEmber}`));
  info.append(embers);
  info.append(el("div", "hero-meta", `deck ${deckCount} · hand ${handCount}`));
  node.append(portrait, info);
  node.title = `${name}: ${hp}/${maxHp} health`;
  return node;
}
