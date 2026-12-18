// Emberfall Duels — pure rules engine. No DOM, no timers: the UI drives it
// action by action, and the same code runs headless AI-vs-AI balance sims.
// State is plain JSON (the RNG is an integer in the state), so the AI can
// clone a position, try a line, and score the result before committing.

import { CARD_BY_ID, PLAYER_DECK, OPPONENTS } from "./cards.js";

export const other = (side) => (side === "player" ? "ai" : "player");
export const MAX_BOARD = 7;
export const MAX_HAND = 10;

function rand(state) {
  // mulberry32 step, kept in-state so clones stay deterministic.
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffled(state, ids) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function hero(deckIds, hp) {
  return {
    hp, maxHp: hp, ember: 0, maxEmber: 0, fatigue: 0,
    deck: deckIds, hand: [], board: [],
  };
}

export function createGame({ seed = 1, opponentIndex = 0, difficulty = "adept", playerHp = 30 } = {}) {
  const opp = OPPONENTS[opponentIndex];
  const state = {
    seed: seed | 0, turn: 0, active: "player", winner: null,
    opponentIndex, difficulty, nextUid: 1, log: [], events: [],
    heroes: null,
  };
  const aiHp = opp.hp + (difficulty === "archmage" ? 2 : 0);
  state.heroes = {
    player: hero(shuffled(state, PLAYER_DECK), playerHp),
    ai: hero(shuffled(state, opp.deck), aiHp),
  };
  // Opening hands; the second player draws one extra as compensation.
  for (let i = 0; i < 4; i++) drawCard(state, "player", true);
  for (let i = 0; i < 5; i++) drawCard(state, "ai", true);
  // Opening-hand guarantee: nobody starts with a hand they cannot play.
  // If a side has no card costing 2 or less, swap its priciest card for
  // the cheapest one left in its deck.
  for (const side of ["player", "ai"]) {
    const h = state.heroes[side];
    if (h.hand.some((id) => CARD_BY_ID[id].cost <= 2)) continue;
    const deckIdx = h.deck.findIndex((id) => CARD_BY_ID[id].cost <= 2);
    if (deckIdx === -1) continue;
    let pricey = 0;
    h.hand.forEach((id, i) => { if (CARD_BY_ID[id].cost > CARD_BY_ID[h.hand[pricey]].cost) pricey = i; });
    [h.hand[pricey], h.deck[deckIdx]] = [h.deck[deckIdx], h.hand[pricey]];
  }
  startTurn(state, "player");
  return state;
}

export function drawCard(state, side, silent = false) {
  const h = state.heroes[side];
  if (h.deck.length === 0) {
    h.fatigue += 1;
    damageHero(state, side, h.fatigue, "fatigue");
    if (!silent) log(state, `${label(side)} is out of cards — fatigue ${h.fatigue}!`);
    return null;
  }
  const id = h.deck.pop();
  if (h.hand.length >= MAX_HAND) {
    if (!silent) log(state, `${label(side)}'s hand is full — ${CARD_BY_ID[id].name} burns away.`);
    return null;
  }
  h.hand.push(id);
  return id;
}

const label = (side) => (side === "player" ? "You" : "Opponent");
function log(state, text) { state.log.push(text); if (state.log.length > 60) state.log.shift(); }
function emit(state, ev) { state.events.push(ev); }

export function startTurn(state, side) {
  state.active = side;
  if (side === "player") state.turn += 1;
  const h = state.heroes[side];
  h.maxEmber = Math.min(10, h.maxEmber + 1);
  h.ember = h.maxEmber;
  for (const u of h.board) { u.exhausted = false; u.justPlayed = false; }
  if (!(state.turn === 1 && side === "player")) drawCard(state, side);
  emit(state, { type: "turn", side, turn: state.turn });
}

export function endTurn(state, side) {
  if (state.winner) return;
  startTurn(state, other(side));
}

function makeUnit(state, defId) {
  const d = CARD_BY_ID[defId];
  return {
    uid: state.nextUid++, defId, atk: d.atk, hp: d.hp, maxHp: d.hp,
    kw: [...d.kw], exhausted: !d.kw.includes("swift"), justPlayed: true,
    wardUsed: false,
  };
}

export function validTargets(state, side, def) {
  const foe = other(side);
  const units = (s) => state.heroes[s].board.map((u) => ({ kind: "unit", side: s, uid: u.uid }));
  switch (def.target) {
    case "any": return [{ kind: "hero", side: foe }, { kind: "hero", side }, ...units(foe), ...units(side)];
    case "unit": return [...units(foe), ...units(side)];
    case "allyUnit": return units(side);
    default: return [];
  }
}

export function canPlay(state, side, handIndex) {
  if (state.winner || state.active !== side) return false;
  const h = state.heroes[side];
  const def = CARD_BY_ID[h.hand[handIndex]];
  if (!def || def.cost > h.ember) return false;
  if (def.type === "unit" && h.board.length >= MAX_BOARD) return false;
  if ((def.target === "allyUnit" || def.target === "unit") &&
      validTargets(state, side, def).length === 0 && def.type === "spell") return false;
  return true;
}

function findUnit(state, target) {
  return state.heroes[target.side].board.find((u) => u.uid === target.uid) || null;
}

function damageHero(state, side, amount, source = "") {
  const h = state.heroes[side];
  h.hp -= amount;
  emit(state, { type: "heroDamage", side, amount, source });
  checkWinner(state);
}

function healHero(state, side, amount) {
  const h = state.heroes[side];
  const healed = Math.min(amount, h.maxHp - h.hp);
  h.hp += healed;
  if (healed > 0) emit(state, { type: "heal", side, amount: healed });
}

function damageUnit(state, side, unit, amount, sourceKw = []) {
  if (amount <= 0) return;
  if (unit.kw.includes("ward") && !unit.wardUsed) {
    unit.wardUsed = true;
    emit(state, { type: "ward", side, uid: unit.uid });
    return;
  }
  unit.hp -= amount;
  emit(state, { type: "unitDamage", side, uid: unit.uid, amount });
  if (sourceKw.includes("venom")) unit.hp = Math.min(unit.hp, 0);
}

function sweepDead(state) {
  for (const side of ["player", "ai"]) {
    const h = state.heroes[side];
    const dead = h.board.filter((u) => u.hp <= 0);
    for (const u of dead) {
      emit(state, { type: "death", side, uid: u.uid, defId: u.defId });
      log(state, `${CARD_BY_ID[u.defId].name} falls.`);
    }
    h.board = h.board.filter((u) => u.hp > 0);
  }
  checkWinner(state);
}

function checkWinner(state) {
  if (state.winner) return;
  const p = state.heroes.player.hp, a = state.heroes.ai.hp;
  if (p <= 0 && a <= 0) state.winner = "draw";
  else if (a <= 0) state.winner = "player";
  else if (p <= 0) state.winner = "ai";
  if (state.winner) emit(state, { type: "gameOver", winner: state.winner });
}

function applyEffect(state, side, def, target) {
  const foe = other(side);
  const hit = (amount) => {
    if (!target) return;
    if (target.kind === "hero") damageHero(state, target.side, amount, def.id);
    else { const u = findUnit(state, target); if (u) damageUnit(state, target.side, u, amount); }
  };
  switch (def.fx) {
    case "dmg3": hit(3); break;
    case "dmg2any": hit(2); break;
    case "dmg4unit": hit(4); break;
    case "drain3": hit(3); healHero(state, side, 3); break;
    case "aoe2":
      for (const u of [...state.heroes[foe].board]) damageUnit(state, foe, u, 2);
      break;
    case "heal5draw": healHero(state, side, 5); drawCard(state, side); break;
    case "draw1": drawCard(state, side); break;
    case "draw2": drawCard(state, side); drawCard(state, side); break;
    case "buff22": case "buff33": {
      const n = def.fx === "buff22" ? 2 : 3;
      const u = target && findUnit(state, target);
      if (u) { u.atk += n; u.hp += n; u.maxHp += n; emit(state, { type: "buff", side, uid: u.uid, amount: n }); }
      break;
    }
    case "saplings":
      for (let i = 0; i < 2 && state.heroes[side].board.length < MAX_BOARD; i++)
        state.heroes[side].board.push(makeUnit(state, "sapling"));
      break;
    case "rats":
      for (let i = 0; i < 2 && state.heroes[side].board.length < MAX_BOARD; i++)
        state.heroes[side].board.push(makeUnit(state, "gloom_rat"));
      break;
  }
  sweepDead(state);
}

export function playCard(state, side, handIndex, target = null) {
  if (!canPlay(state, side, handIndex)) return false;
  const h = state.heroes[side];
  const def = CARD_BY_ID[h.hand[handIndex]];
  // A targeted battlecry with no legal target simply fizzles; a targeted
  // spell was already refused by canPlay when it had no target at all.
  if (def.target && def.target !== "none" && target) {
    const ok = validTargets(state, side, def).some(
      (t) => t.kind === target.kind && t.side === target.side && t.uid === target.uid);
    if (!ok) return false;
  }
  h.hand.splice(handIndex, 1);
  h.ember -= def.cost;
  emit(state, { type: "play", side, defId: def.id });
  log(state, `${label(side)} plays ${def.name}.`);
  if (def.type === "unit") {
    const unit = makeUnit(state, def.id);
    h.board.push(unit);
    emit(state, { type: "summon", side, uid: unit.uid, defId: def.id });
  }
  if (def.fx) applyEffect(state, side, def, target);
  sweepDead(state);
  return true;
}

export function attackTargets(state, side) {
  const foe = other(side);
  const guards = state.heroes[foe].board.filter((u) => u.kw.includes("guard"));
  if (guards.length) return guards.map((u) => ({ kind: "unit", side: foe, uid: u.uid }));
  return [
    { kind: "hero", side: foe },
    ...state.heroes[foe].board.map((u) => ({ kind: "unit", side: foe, uid: u.uid })),
  ];
}

export function readyAttackers(state, side) {
  if (state.winner || state.active !== side) return [];
  return state.heroes[side].board.filter((u) => !u.exhausted && u.atk > 0);
}

export function attack(state, side, attackerUid, target) {
  const foe = other(side);
  const atk = state.heroes[side].board.find((u) => u.uid === attackerUid);
  if (!atk || atk.exhausted || state.winner || state.active !== side) return false;
  const legal = attackTargets(state, side).some(
    (t) => t.kind === target.kind && t.side === target.side && t.uid === target.uid);
  if (!legal) return false;
  atk.exhausted = true;
  emit(state, { type: "attack", side, uid: atk.uid, target });
  log(state, `${CARD_BY_ID[atk.defId].name} attacks ${target.kind === "hero" ? label(foe).toLowerCase() : CARD_BY_ID[findUnit(state, target).defId].name}.`);
  if (target.kind === "hero") {
    damageHero(state, foe, atk.atk, atk.defId);
    if (atk.kw.includes("drain")) healHero(state, side, atk.atk);
  } else {
    const def = findUnit(state, target);
    const dealt = atk.atk, taken = def.atk;
    damageUnit(state, foe, def, dealt, atk.kw);
    damageUnit(state, side, atk, taken, def.kw);
    if (def.kw.includes("thorns")) damageUnit(state, side, atk, 1);
    if (atk.kw.includes("drain") && dealt > 0) healHero(state, side, dealt);
  }
  sweepDead(state);
  return true;
}

// ---------------------------------------------------------------- AI ----
// The opponent evaluates a position, then greedily takes the best single
// action (play or attack) it can find by cloning and scoring outcomes.
// Difficulty changes how much noise it adds and how much it values face
// damage: Apprentice blunders, Archmage is near-exact and hunts lethal.

const KW_VALUE = { guard: 1.6, swift: 1.0, ward: 1.8, venom: 2.2, drain: 1.4, thorns: 0.8 };

function unitValue(u) {
  let v = u.atk * 1.15 + u.hp * 0.95;
  for (const kw of u.kw) v += KW_VALUE[kw] || 0;
  if (u.kw.includes("ward") && u.wardUsed) v -= KW_VALUE.ward;
  if (u.exhausted) v -= 0.4;
  return v;
}

export function evaluate(state, side) {
  if (state.winner === side) return 10000;
  if (state.winner === other(side)) return -10000;
  if (state.winner === "draw") return -500;
  const me = state.heroes[side], foe = state.heroes[other(side)];
  let score = 0;
  score += me.board.reduce((s, u) => s + unitValue(u), 0);
  score -= foe.board.reduce((s, u) => s + unitValue(u), 0) * 1.05;
  score += (me.hp - foe.hp) * 0.55;
  score += me.hand.length * 1.7 - foe.hand.length * 1.5;
  score += (me.deck.length - foe.deck.length) * 0.08;
  // Lethal next turn is worth leaning into; being dead on board is dire.
  const myReach = me.board.filter((u) => !u.exhausted).reduce((s, u) => s + u.atk, 0);
  const foeReach = foe.board.reduce((s, u) => s + u.atk, 0);
  if (myReach >= foe.hp) score += 25;
  if (foeReach >= me.hp) score -= 18;
  return score;
}

function clone(state) {
  const c = JSON.parse(JSON.stringify(state));
  c.events = [];
  return c;
}

// One AI decision: {kind:'play', handIndex, target} | {kind:'attack', uid,
// target} | {kind:'end'}. The UI applies it with animation, then asks again.
export function aiNextAction(state, difficulty = state.difficulty, side = "ai") {
  if (state.winner || state.active !== side) return { kind: "end" };
  const noise = difficulty === "apprentice" ? 4.5 : difficulty === "adept" ? 0.9 : 0.15;
  const base = evaluate(state, side);
  let best = null, bestScore = -Infinity;
  const consider = (action, apply) => {
    const sim = clone(state);
    if (!apply(sim)) return;
    let s = evaluate(sim, side);
    // Playing a card should also spend ember efficiently, not hoard it.
    if (action.kind === "play") s += CARD_BY_ID[state.heroes[side].hand[action.handIndex]].cost * 0.35;
    s += (rand(state) - 0.5) * 2 * noise;
    if (s > bestScore) { bestScore = s; best = action; }
  };
  // Card plays (each playable card × each sensible target).
  const h = state.heroes[side];
  h.hand.forEach((id, i) => {
    if (!canPlay(state, side, i)) return;
    const def = CARD_BY_ID[id];
    const targets = def.target && def.target !== "none" ? validTargets(state, side, def) : [null];
    // Buffs on own units and damage on anything are all worth scoring;
    // cap the fan-out so a full board stays fast.
    for (const t of targets.slice(0, 16))
      consider({ kind: "play", handIndex: i, target: t }, (sim) => playCard(sim, side, i, t));
  });
  // Attacks.
  for (const u of readyAttackers(state, side))
    for (const t of attackTargets(state, side))
      consider({ kind: "attack", uid: u.uid, target: t }, (sim) => attack(sim, side, u.uid, t));
  // Take the action if it does not make the position meaningfully worse;
  // unspent ember and unswung units are wasted value, so bias to acting.
  if (best && bestScore > base - 2.2) return best;
  return { kind: "end" };
}

export function applyAiAction(state, action, side = "ai") {
  if (action.kind === "play") return playCard(state, side, action.handIndex, action.target);
  if (action.kind === "attack") return attack(state, side, action.uid, action.target);
  endTurn(state, side);
  return true;
}

// A whole AI turn at once (balance sims, and a fallback if animation is off).
export function aiTakeTurn(state, difficulty = state.difficulty) {
  let guard = 0;
  while (!state.winner && state.active === "ai" && guard++ < 60) {
    const action = aiNextAction(state, difficulty);
    applyAiAction(state, action);
    if (action.kind === "end") break;
  }
  if (!state.winner && state.active === "ai") endTurn(state, "ai");
}
