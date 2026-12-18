// Emberfall Duels — the card pool, decks and opponents.
// Every name, creature and spell here is original to this game.
// Four suits, told apart by colour AND shape:
//   ember ◆ (aggression, direct damage)   tide ≈ (draw, healing, Ward)
//   thorn ❧ (big bodies, Guard, growth)   shade ☾ (Venom, Drain, tricks)

export const SUITS = {
  ember: { glyph: "◆", label: "Ember", hue: 18 },
  tide:  { glyph: "≈", label: "Tide",  hue: 205 },
  thorn: { glyph: "❧", label: "Thorn", hue: 130 },
  shade: { glyph: "☾", label: "Shade", hue: 275 },
};

// kw: guard = enemies must attack this first · swift = may attack at once
//     ward = shrugs off the first damage it takes · venom = destroys any
//     unit it damages · drain = damage it deals heals your hero
//     thorns = deals 1 back to its attacker
// fx: battlecry / spell effect id, resolved in engine.js
export const CARDS = [
  // ---- Ember -------------------------------------------------------------
  { id: "cinder_imp",    name: "Cinder Imp",      suit: "ember", cost: 1, type: "unit", atk: 2, hp: 1, kw: [],              art: "♨", text: "Small, loud, already on fire." },
  { id: "ash_runner",    name: "Ash Runner",      suit: "ember", cost: 2, type: "unit", atk: 3, hp: 2, kw: ["swift"],       art: "➤", text: "Swift — may attack the turn it arrives." },
  { id: "ember_lance",   name: "Ember Lance",     suit: "ember", cost: 2, type: "spell", fx: "dmg3", target: "any",    art: "†", text: "Deal 3 damage to any target." },
  { id: "forge_hound",   name: "Forge Hound",     suit: "ember", cost: 3, type: "unit", atk: 4, hp: 3, kw: [],              art: "♞", text: "It fetches. Mostly sparks." },
  { id: "kindle_smith",  name: "Kindle Smith",    suit: "ember", cost: 3, type: "unit", atk: 3, hp: 3, kw: [], fx: "buff22", target: "allyUnit", art: "⚒", text: "Arrival: give a friendly unit +2/+2." },
  { id: "pyre_herald",   name: "Pyre Herald",     suit: "ember", cost: 4, type: "unit", atk: 5, hp: 4, kw: [], fx: "dmg2any", target: "any", art: "♜", text: "Arrival: deal 2 damage to any target." },
  { id: "cinder_storm",  name: "Cinder Storm",    suit: "ember", cost: 5, type: "spell", fx: "aoe2", target: "none",   art: "✺", text: "Deal 2 damage to all enemy units." },
  { id: "magma_colossus",name: "Magma Colossus",  suit: "ember", cost: 7, type: "unit", atk: 8, hp: 8, kw: [],              art: "♟", text: "The mountain, walking to work." },
  // ---- Tide --------------------------------------------------------------
  { id: "foam_sprite",   name: "Foam Sprite",     suit: "tide", cost: 1, type: "unit", atk: 1, hp: 2, kw: ["ward"],        art: "❀", text: "Ward — shrugs off the first damage it takes." },
  { id: "tidecaller",    name: "Tidecaller",      suit: "tide", cost: 2, type: "unit", atk: 2, hp: 3, kw: [], fx: "draw1", target: "none", art: "♆", text: "Arrival: draw a card." },
  { id: "second_wind",   name: "Second Wind",     suit: "tide", cost: 2, type: "spell", fx: "heal5draw", target: "none", art: "↺", text: "Restore 5 health to your hero. Draw a card." },
  { id: "mist_warden",   name: "Mist Warden",     suit: "tide", cost: 3, type: "unit", atk: 2, hp: 6, kw: ["guard", "ward"], art: "♝", text: "Guard, Ward. Enemies must attack this first." },
  { id: "riptide",       name: "Riptide",         suit: "tide", cost: 3, type: "spell", fx: "dmg4unit", target: "unit", art: "≋", text: "Deal 4 damage to a unit." },
  { id: "pearl_drake",   name: "Pearl Drake",     suit: "tide", cost: 5, type: "unit", atk: 5, hp: 6, kw: ["ward"],        art: "🐚", text: "Ward. It hoards only compliments." },
  { id: "deep_oracle",   name: "Deep Oracle",     suit: "tide", cost: 4, type: "unit", atk: 3, hp: 5, kw: [], fx: "draw2", target: "none", art: "◉", text: "Arrival: draw two cards." },
  { id: "leviathan",     name: "The Undertow",    suit: "tide", cost: 8, type: "unit", atk: 9, hp: 10, kw: ["guard"],      art: "♛", text: "Guard. The sea, keeping its promise." },
  // ---- Thorn -------------------------------------------------------------
  { id: "sproutling",    name: "Sproutling",      suit: "thorn", cost: 1, type: "unit", atk: 1, hp: 3, kw: ["thorns"],     art: "♣", text: "Thorns — deals 1 back to its attacker." },
  { id: "briar_boar",    name: "Briar Boar",      suit: "thorn", cost: 2, type: "unit", atk: 3, hp: 3, kw: ["thorns"],     art: "♠", text: "Thorns. It charges first and apologises never." },
  { id: "grove_keeper",  name: "Grove Keeper",    suit: "thorn", cost: 3, type: "unit", atk: 3, hp: 5, kw: ["guard"],      art: "♧", text: "Guard — enemies must attack this first." },
  { id: "wild_growth",   name: "Wild Growth",     suit: "thorn", cost: 2, type: "spell", fx: "buff33", target: "allyUnit", art: "✿", text: "Give a friendly unit +3/+3." },
  { id: "twin_saplings", name: "Twin Saplings",   suit: "thorn", cost: 3, type: "spell", fx: "saplings", target: "none", art: "⚘", text: "Summon two 2/2 Saplings with Thorns." },
  { id: "elder_oak",     name: "Elder Oakheart",  suit: "thorn", cost: 6, type: "unit", atk: 6, hp: 9, kw: ["guard", "thorns"], art: "♚", text: "Guard, Thorns. Older than the duel, patient as winter." },
  { id: "thornmaw",      name: "Thornmaw",        suit: "thorn", cost: 5, type: "unit", atk: 6, hp: 5, kw: ["swift"],      art: "❦", text: "Swift. The hedge learned to hunt." },
  // ---- Shade -------------------------------------------------------------
  { id: "gloom_rat",     name: "Gloom Rat",       suit: "shade", cost: 1, type: "unit", atk: 1, hp: 1, kw: ["venom"],       art: "☽", text: "Venom — destroys any unit it damages." },
  { id: "veil_assassin", name: "Veil Assassin",   suit: "shade", cost: 3, type: "unit", atk: 4, hp: 2, kw: ["swift"],       art: "♟", text: "Swift. You saw her. That was the mistake." },
  { id: "siphon",        name: "Siphon",          suit: "shade", cost: 3, type: "spell", fx: "drain3", target: "any",    art: "♱", text: "Deal 3 damage to any target. Restore 3 health to your hero." },
  { id: "dusk_revenant", name: "Dusk Revenant",   suit: "shade", cost: 4, type: "unit", atk: 4, hp: 5, kw: ["drain"],       art: "♞", text: "Drain — damage it deals heals your hero." },
  { id: "hollow_choir",  name: "Hollow Choir",    suit: "shade", cost: 4, type: "unit", atk: 3, hp: 4, kw: [], fx: "rats", target: "none", art: "♫", text: "Arrival: summon two 1/1 Gloom Rats with Venom." },
  { id: "night_sovereign",name: "Night Sovereign",suit: "shade", cost: 7, type: "unit", atk: 7, hp: 7, kw: ["drain", "ward"], art: "♔", text: "Drain, Ward. She collects debts in person." },
  // ---- Tokens (summoned, never in a deck) --------------------------------
  { id: "sapling",       name: "Sapling",         suit: "thorn", cost: 1, type: "unit", atk: 2, hp: 2, kw: ["thorns"],     art: "⚘", text: "Thorns.", token: true },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

const deck = (pairs) => pairs.flatMap(([id, n]) => Array(n).fill(id));

// The player's 30-card Emberfall deck: a little of every suit, so each
// hand asks a real question — burn it, grow it, hide behind it, drain it.
export const PLAYER_DECK = deck([
  ["cinder_imp", 2], ["foam_sprite", 2], ["sproutling", 1], ["gloom_rat", 1],
  ["ash_runner", 2], ["ember_lance", 2], ["tidecaller", 2], ["briar_boar", 1],
  ["wild_growth", 1], ["forge_hound", 2], ["kindle_smith", 1], ["mist_warden", 2],
  ["grove_keeper", 1], ["riptide", 1], ["veil_assassin", 1],
  ["pyre_herald", 2], ["deep_oracle", 1], ["dusk_revenant", 1],
  ["pearl_drake", 1], ["thornmaw", 1], ["cinder_storm", 1],
  ["elder_oak", 1], ["magma_colossus", 1], ["night_sovereign", 1],
]); // 30

export const OPPONENTS = [
  {
    id: "bram", name: "Bram the Ashwarden", title: "Keeper of the First Hearth",
    face: "♜", hue: 18, hp: 28,
    blurb: "Bram duels the way he tends a fire: feed it early, watch it take the room. Survive his first blaze and his hand runs thin.",
    taunt: "Mind the sparks, little duellist.",
    deck: deck([
      ["cinder_imp", 3], ["ash_runner", 3], ["ember_lance", 2], ["forge_hound", 3],
      ["kindle_smith", 2], ["pyre_herald", 3], ["briar_boar", 2], ["veil_assassin", 2],
      ["cinder_storm", 2], ["thornmaw", 2], ["foam_sprite", 2], ["gloom_rat", 2],
      ["magma_colossus", 2],
    ]),
  },
  {
    id: "vey", name: "Sister Vey", title: "Voice of the Undertow",
    face: "♝", hue: 205, hp: 30,
    blurb: "Vey never hurries. Wardens and oracles hold the tide line while her hand refills — out-value her, or burst her before the deep cards land.",
    taunt: "The tide does not argue. It arrives.",
    deck: deck([
      ["foam_sprite", 3], ["tidecaller", 3], ["second_wind", 2], ["mist_warden", 3],
      ["riptide", 2], ["deep_oracle", 2], ["pearl_drake", 2], ["grove_keeper", 2],
      ["sproutling", 2], ["twin_saplings", 2], ["elder_oak", 2], ["siphon", 2],
      ["leviathan", 1], ["dusk_revenant", 2],
    ]),
  },
  {
    id: "kael", name: "Kael Thornveil", title: "Sovereign of the Hollow Court",
    face: "♔", hue: 275, hp: 32,
    blurb: "The final duel. Venom rats answer your giants, Drain undoes your burn, and the Night Sovereign closes. Trade carefully — every point matters.",
    taunt: "Kneel, or be collected.",
    deck: deck([
      ["gloom_rat", 3], ["sproutling", 2], ["veil_assassin", 3], ["siphon", 2],
      ["dusk_revenant", 3], ["hollow_choir", 2], ["ember_lance", 2], ["ash_runner", 2],
      ["mist_warden", 2], ["pyre_herald", 2], ["thornmaw", 2], ["cinder_storm", 1],
      ["elder_oak", 1], ["night_sovereign", 2], ["magma_colossus", 1],
    ]),
  },
];

export const DIFFICULTIES = [
  { id: "apprentice", label: "Apprentice", note: "A learning opponent — makes loose trades." },
  { id: "adept", label: "Adept", note: "Reads the board, hunts lethal, trades clean." },
  { id: "archmage", label: "Archmage", note: "Near-perfect lines and +2 hero health." },
];
