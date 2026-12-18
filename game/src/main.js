// Emberfall Duels — UI controller: screens, input (mouse + keyboard),
// turn flow with animated AI actions, floating combat numbers, particles,
// the opponent ladder with saved progress, and screenshot/test hooks.

import { CARD_BY_ID, OPPONENTS, DIFFICULTIES } from "./cards.js";
import {
  createGame, canPlay, playCard, attack, attackTargets, readyAttackers,
  validTargets, endTurn, aiNextAction, applyAiAction, other,
} from "./engine.js";
import { el, cardElement, unitElement, cardBackElement, heroElement } from "./render.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------ progress --
const SAVE_KEY = "emberfall-duels-progress";
let progress = { unlocked: 0, wins: {}, games: 0 };
try { progress = { ...progress, ...JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") }; } catch { /* fresh */ }
function saveProgress() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* private mode */ } }

// --------------------------------------------------------------- state --
let state = null;
let opponentIndex = Math.min(progress.unlocked, OPPONENTS.length - 1);
let difficulty = "adept";
let selection = null;      // {kind:'hand', index} | {kind:'attacker', uid}
let busy = false;          // animating / AI thinking: input locked
let stats = { played: 0, attacks: 0, damage: 0 };
let playCounter = 0;

const myTurn = () => state && !state.winner && state.active === "player" && !busy;

// ------------------------------------------------------------- screens --
function buildTitle() {
  const wrap = $("opponents");
  wrap.replaceChildren();
  OPPONENTS.forEach((opp, i) => {
    const locked = i > progress.unlocked;
    const card = el("div", `opp-card${i === opponentIndex ? " chosen" : ""}${locked ? " locked" : ""}`);
    card.append(el("div", "opp-face", locked ? "🔒" : opp.face));
    card.append(el("div", "opp-name", locked ? "A veiled rival" : opp.name));
    card.append(el("div", "opp-title", locked ? "Defeat the previous duellist to reveal them" : opp.title));
    card.append(el("p", "opp-blurb", locked ? "Someone waits beyond the firelight, shuffling a deck you have not seen." : opp.blurb));
    const wins = progress.wins[opp.id] || 0;
    card.append(el("div", "opp-meta", locked ? "🔒 locked" : `♥ ${opp.hp} health · 30 cards${wins ? ` · ★ beaten ${wins}×` : ""}`));
    if (!locked) card.addEventListener("click", () => { opponentIndex = i; sfx("click"); buildTitle(); });
    wrap.append(card);
  });
  const diffs = $("difficulties");
  diffs.replaceChildren();
  for (const d of DIFFICULTIES) {
    const btn = el("button", `diff-btn${d.id === difficulty ? " chosen" : ""}`, d.label);
    btn.type = "button";
    btn.addEventListener("click", () => { difficulty = d.id; sfx("click"); buildTitle(); });
    diffs.append(btn);
  }
  diffs.append(el("div", "diff-note", DIFFICULTIES.find((d) => d.id === difficulty).note));
}

function show(screen) {
  $("title-screen").hidden = screen !== "title";
  $("table").hidden = screen === "title";
  $("end-screen").hidden = screen !== "end";
  if (screen === "title") buildTitle();
}

// -------------------------------------------------------------- render --
function toast(text) { $("toast").textContent = text; }

function targetSet() {
  // Which enemy/ally things are clickable right now, given the selection.
  const targets = new Map();
  if (!state || state.winner || busy) return targets;
  if (selection?.kind === "attacker") {
    for (const t of attackTargets(state, "player")) targets.set(keyOf(t), t);
  } else if (selection?.kind === "hand") {
    const def = CARD_BY_ID[state.heroes.player.hand[selection.index]];
    if (def?.target && def.target !== "none")
      for (const t of validTargets(state, "player", def)) targets.set(keyOf(t), t);
  }
  return targets;
}
const keyOf = (t) => (t.kind === "hero" ? `hero:${t.side}` : `unit:${t.side}:${t.uid}`);

function render() {
  if (!state) return;
  const opp = OPPONENTS[state.opponentIndex];
  const targets = targetSet();
  const p = state.heroes.player, a = state.heroes.ai;

  $("foe-hero").replaceChildren(heroElement({
    face: opp.face, name: opp.name, hp: a.hp, maxHp: a.maxHp,
    ember: a.ember, maxEmber: a.maxEmber, deckCount: a.deck.length,
    handCount: a.hand.length, side: "ai", targetable: targets.has("hero:ai"),
  }));
  $("my-hero").replaceChildren(heroElement({
    face: "♟", name: "You, the Emberfall duellist", hp: p.hp, maxHp: p.maxHp,
    ember: p.ember, maxEmber: p.maxEmber, deckCount: p.deck.length,
    handCount: p.hand.length, side: "player", targetable: targets.has("hero:player"),
  }));
  for (const side of ["ai", "player"]) {
    const heroNode = document.querySelector(`.hero-${side}`);
    heroNode.addEventListener("click", () => onTarget({ kind: "hero", side }));
  }

  const foeHand = $("foe-hand");
  foeHand.replaceChildren(...a.hand.map(() => cardBackElement()));

  const ready = new Set(readyAttackers(state, "player").map((u) => u.uid));
  const board = (side, node) => {
    node.replaceChildren(...state.heroes[side].board.map((u) => {
      const unit = unitElement(u, {
        ready: side === "player" && myTurn() && ready.has(u.uid),
        selected: selection?.kind === "attacker" && selection.uid === u.uid,
        targetable: targets.has(`unit:${side}:${u.uid}`),
        foe: side === "ai",
      });
      unit.addEventListener("click", () => onUnitClick(side, u.uid));
      return unit;
    }));
  };
  board("ai", $("foe-board"));
  board("player", $("my-board"));

  const hand = $("my-hand");
  hand.replaceChildren(...p.hand.map((id, i) => {
    const def = CARD_BY_ID[id];
    const card = cardElement(id, {
      playable: myTurn() && canPlay(state, "player", i),
      selected: selection?.kind === "hand" && selection.index === i,
      dimmed: !canPlay(state, "player", i) && state.active === "player",
    });
    const n = p.hand.length;
    const tilt = n > 1 ? (i - (n - 1) / 2) * Math.min(4.5, 26 / n) : 0;
    const lift = Math.abs(i - (n - 1) / 2) * 3;
    card.style.transform = `rotate(${tilt}deg) translateY(${lift}px)`;
    card.style.margin = n <= 4 ? "0 5px" : n <= 6 ? "0 -4px" : "0 -13px";
    card.dataset.index = i;
    card.addEventListener("click", () => onHandClick(i));
    return card;
  }));

  $("log").replaceChildren(...state.log.slice(-7).map((line) => el("div", "", line)));
  $("turn-banner").textContent = state.winner
    ? "The duel is decided"
    : state.active === "player" ? `Your turn · round ${state.turn}` : `${opp.name.split(" ")[0]} is thinking…`;
  const endBtn = $("btn-end");
  endBtn.disabled = !myTurn();
  const nothingToDo = myTurn() &&
    !p.hand.some((_, i) => canPlay(state, "player", i)) &&
    readyAttackers(state, "player").length === 0;
  endBtn.classList.toggle("pulse", nothingToDo);
  $("hintbar").textContent = hintText();
}

function hintText() {
  if (!state || state.winner) return "";
  if (busy) return "Watch the rival's move…";
  if (selection?.kind === "hand") {
    const def = CARD_BY_ID[state.heroes.player.hand[selection.index]];
    return `Choose a target for ${def.name} — or Esc to cancel.`;
  }
  if (selection?.kind === "attacker") return "Choose what to attack — red outlines are legal targets. Esc cancels.";
  if (state.active !== "player") return "";
  return "Click a glowing card to play it · click a gold-rimmed unit to attack · E ends your turn.";
}

// ------------------------------------------------------------ fx layer --
function floatAt(node, text, cls = "") {
  if (!node) return;
  const r = node.getBoundingClientRect();
  const span = el("div", `float-num ${cls}`, text);
  span.style.left = `${r.left + r.width / 2}px`;
  span.style.top = `${r.top + r.height / 2}px`;
  document.body.append(span);
  setTimeout(() => span.remove(), 1100);
}
function nodeFor(side, uid) {
  return uid === undefined
    ? document.querySelector(`.hero-${side}`)
    : document.querySelector(`.unit[data-uid="${uid}"]`);
}

function drainEvents() {
  const events = state.events.splice(0);
  for (const ev of events) {
    if (ev.type === "heroDamage") {
      floatAt(nodeFor(ev.side), `−${ev.amount}`);
      nodeFor(ev.side)?.classList.add("shake");
      sfx("hurt");
      if (ev.side === "ai") stats.damage += ev.amount;
    } else if (ev.type === "unitDamage") floatAt(nodeFor(ev.side, ev.uid), `−${ev.amount}`);
    else if (ev.type === "heal") { floatAt(nodeFor(ev.side), `+${ev.amount}`, "heal"); sfx("heal"); }
    else if (ev.type === "buff") floatAt(nodeFor(ev.side, ev.uid), `+${ev.amount}/+${ev.amount}`, "buff");
    else if (ev.type === "ward") { floatAt(nodeFor(ev.side, ev.uid), "Ward!", "ward"); sfx("ward"); }
    else if (ev.type === "death") sfx("death");
  }
  return events;
}

const fxCanvas = $("fx");
const fxCtx = fxCanvas.getContext("2d");
let particles = [];
function burst(x, y, colors, count = 90) {
  fxCanvas.width = innerWidth; fxCanvas.height = innerHeight;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2, speed = 1 + Math.random() * 5;
    particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2.4,
      life: 1, size: 2 + Math.random() * 4, color: colors[i % colors.length],
    });
  }
  requestAnimationFrame(tickParticles);
}
function tickParticles() {
  fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  particles = particles.filter((pt) => pt.life > 0);
  for (const pt of particles) {
    pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.09; pt.life -= 0.014;
    fxCtx.globalAlpha = Math.max(0, pt.life);
    fxCtx.fillStyle = pt.color;
    fxCtx.beginPath(); fxCtx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); fxCtx.fill();
  }
  fxCtx.globalAlpha = 1;
  if (particles.length) requestAnimationFrame(tickParticles);
}

// ------------------------------------------------------------ gameplay --
function startGame(oppIndex = opponentIndex, diff = difficulty, seed = (Math.random() * 1e9) | 0) {
  opponentIndex = oppIndex; difficulty = diff;
  state = createGame({ seed, opponentIndex: oppIndex, difficulty: diff });
  selection = null; busy = false; stats = { played: 0, attacks: 0, damage: 0 };
  show("table");
  render();
  const opp = OPPONENTS[oppIndex];
  toast(`“${opp.taunt}” — ${opp.name}`);
  sfx("turn");
}

async function onHandClick(index) {
  if (!myTurn()) return;
  if (selection?.kind === "hand" && selection.index === index) { selection = null; render(); return; }
  const def = CARD_BY_ID[state.heroes.player.hand[index]];
  if (!canPlay(state, "player", index)) {
    sfx("error");
    toast(def.cost > state.heroes.player.ember
      ? `${def.name} costs ${def.cost}◆ — you have ${state.heroes.player.ember}◆.`
      : `${def.name} needs a target that isn't there, or the board is full.`);
    return;
  }
  if (def.target && def.target !== "none" && validTargets(state, "player", def).length > 0) {
    selection = { kind: "hand", index };
    sfx("click"); render();
    return;
  }
  await playFromHand(index, null);
}

async function playFromHand(index, target) {
  const def = CARD_BY_ID[state.heroes.player.hand[index]];
  selection = null; busy = true; render();
  const cardNode = document.querySelector(`#my-hand .card[data-index="${index}"]`);
  if (cardNode) {
    cardNode.style.transform = "translateY(-120px) scale(1.18)";
    cardNode.style.zIndex = 30;
    await sleep(240);
  }
  playCard(state, "player", index, target);
  stats.played += 1; playCounter += 1;
  sfx(def.type === "unit" ? "summon" : "spell", playCounter);
  busy = false;
  render(); drainEvents();
  checkEnd();
}

function onUnitClick(side, uid) {
  if (!myTurn()) return;
  if (selection) { onTarget({ kind: "unit", side, uid }); return; }
  if (side !== "player") return;
  const unit = state.heroes.player.board.find((u) => u.uid === uid);
  if (!unit) return;
  if (unit.exhausted) {
    sfx("error");
    toast(unit.justPlayed && !unit.kw.includes("swift")
      ? `${CARD_BY_ID[unit.defId].name} just arrived — it attacks next turn (Swift units attack at once).`
      : `${CARD_BY_ID[unit.defId].name} has already attacked this turn.`);
    return;
  }
  selection = { kind: "attacker", uid };
  sfx("click"); render();
}

async function onTarget(target) {
  if (!myTurn() || !selection) return;
  const targets = targetSet();
  if (!targets.has(keyOf(target))) {
    if (selection.kind === "attacker" && target.side === "ai") {
      sfx("error"); toast("A Guard unit blocks the way — it must be attacked first.");
    }
    return;
  }
  if (selection.kind === "hand") { await playFromHand(selection.index, target); return; }
  const uid = selection.uid;
  selection = null; busy = true; render();
  await lunge(uid, target);
  attack(state, "player", uid, target);
  stats.attacks += 1;
  sfx("attack");
  busy = false;
  render(); drainEvents();
  checkEnd();
}

async function lunge(uid, target) {
  const from = nodeFor("player", uid) || nodeFor("ai", uid);
  const to = target.kind === "hero" ? nodeFor(target.side) : nodeFor(target.side, target.uid);
  if (!from || !to) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const dx = (b.left + b.width / 2 - (a.left + a.width / 2)) * 0.72;
  const dy = (b.top + b.height / 2 - (a.top + a.height / 2)) * 0.72;
  from.classList.add("lunging");
  from.style.transition = "transform .17s ease-in";
  from.style.transform = `translate(${dx}px, ${dy}px) scale(1.1) rotate(${dx > 0 ? 4 : -4}deg)`;
  await sleep(190);
  from.style.transition = "transform .2s ease-out";
  from.style.transform = "";
  await sleep(150);
}

async function endMyTurn() {
  if (!myTurn()) return;
  selection = null; busy = true;
  endTurn(state, "player");
  render(); drainEvents();
  if (checkEnd()) return;
  await aiTurn();
}

async function aiTurn() {
  const opp = OPPONENTS[state.opponentIndex];
  await sleep(650);
  let guard = 0;
  while (!state.winner && state.active === "ai" && guard++ < 40) {
    const action = aiNextAction(state, difficulty);
    if (action.kind === "play") {
      const def = CARD_BY_ID[state.heroes.ai.hand[action.handIndex]];
      toast(`${opp.name} plays ${def.name} (${def.cost}◆) — ${def.text}`);
      await sleep(780);
      applyAiAction(state, action);
      sfx(def.type === "unit" ? "summon" : "spell", ++playCounter);
      render(); drainEvents();
      await sleep(420);
    } else if (action.kind === "attack") {
      const unit = state.heroes.ai.board.find((u) => u.uid === action.uid);
      toast(`${CARD_BY_ID[unit.defId].name} attacks!`);
      await lunge(action.uid, action.target);
      applyAiAction(state, action);
      sfx("attack");
      render(); drainEvents();
      await sleep(460);
    } else {
      applyAiAction(state, action); // end turn
      break;
    }
    if (state.winner) break;
  }
  busy = false;
  if (!checkEnd()) {
    render(); drainEvents();
    toast(`Your turn — ${state.heroes.player.ember}◆ ember, draw well.`);
    sfx("turn");
  }
}

function checkEnd() {
  if (!state?.winner) return false;
  busy = false; selection = null;
  render(); drainEvents();
  const opp = OPPONENTS[state.opponentIndex];
  const won = state.winner === "player";
  const draw = state.winner === "draw";
  progress.games += 1;
  if (won) {
    progress.wins[opp.id] = (progress.wins[opp.id] || 0) + 1;
    progress.unlocked = Math.max(progress.unlocked, Math.min(state.opponentIndex + 1, OPPONENTS.length - 1));
  }
  saveProgress();
  setTimeout(() => {
    const end = $("end-screen");
    end.classList.toggle("defeat", !won);
    $("end-glyph").textContent = won ? "✦" : draw ? "◆" : "☾";
    $("end-title").textContent = won ? "Victory!" : draw ? "A shared fall" : "Defeat";
    $("end-text").textContent = won
      ? (state.opponentIndex === OPPONENTS.length - 1
        ? `${opp.name} bows, and the Hollow Court goes dark. You are the Emberfall champion — every suit, mastered.`
        : `${opp.name} yields the table. ${OPPONENTS[state.opponentIndex + 1].name} has heard of you, and is shuffling.`)
      : draw
        ? "Both hearts gutter out together. The fire keeps the pot — duel again."
        : `${opp.name} keeps the table this time. “${opp.taunt}” Study the trades, guard your life total, and run it back.`;
    $("end-stats").innerHTML =
      `Rounds ${state.turn} · cards played ${stats.played} · attacks ${stats.attacks} · damage to the rival hero ${stats.damage}` +
      `<br>Your health ${Math.max(0, state.heroes.player.hp)}♥ · rival health ${Math.max(0, state.heroes.ai.hp)}♥ · difficulty ${difficulty}`;
    $("btn-next").hidden = !(won && state.opponentIndex < OPPONENTS.length - 1);
    show("end");
    sfx(won ? "win" : "lose");
    if (won) burst(innerWidth / 2, innerHeight * 0.36, ["#ffb14d", "#ffd98a", "#5db9e8", "#7ed07e", "#c49af0"], 150);
  }, 1050);
  return true;
}

// --------------------------------------------------------------- input --
$("btn-start").addEventListener("click", () => { sfx("click"); startGame(); });
$("btn-end").addEventListener("click", endMyTurn);
$("btn-rematch").addEventListener("click", () => startGame(state.opponentIndex, difficulty));
$("btn-next").addEventListener("click", () => startGame(Math.min(state.opponentIndex + 1, OPPONENTS.length - 1), difficulty));
$("btn-menu").addEventListener("click", () => show("title"));
$("btn-concede").addEventListener("click", () => {
  if (!state || state.winner || busy) return;
  state.heroes.player.hp = 0;
  state.winner = "ai";
  toast("You concede the duel.");
  checkEnd();
});
const openHelp = () => { $("help").hidden = false; };
$("btn-help").addEventListener("click", openHelp);
$("btn-rules").addEventListener("click", openHelp);
$("btn-help-close").addEventListener("click", () => { $("help").hidden = true; });
$("btn-mute").addEventListener("click", toggleMute);
function toggleMute() {
  setMuted(!isMuted());
  $("btn-mute").textContent = isMuted() ? "♪ Muted" : "♪ Sound";
}

let cursor = 0;
document.addEventListener("keydown", (event) => {
  const key = event.key;
  if (!$("help").hidden) { if (key === "Escape" || key === "h" || key === "H") $("help").hidden = true; return; }
  if (key === "h" || key === "H") { openHelp(); return; }
  if (key === "m" || key === "M") { toggleMute(); return; }
  if (!$("title-screen").hidden) { if (key === "Enter") startGame(); return; }
  if (!$("end-screen").hidden) { if (key === "Enter") startGame(state.opponentIndex, difficulty); return; }
  if (!state || busy) return;
  if (key === "Escape") { selection = null; render(); return; }
  if (key === "e" || key === "E") { endMyTurn(); return; }
  const hand = state.heroes.player.hand;
  if (key === "ArrowRight" || key === "ArrowLeft") {
    cursor = (cursor + (key === "ArrowRight" ? 1 : -1) + hand.length) % Math.max(1, hand.length);
    selection = hand.length ? { kind: "hand-cursor", index: cursor } : null;
    render();
    document.querySelector(`#my-hand .card[data-index="${cursor}"]`)?.classList.add("selected");
    const def = CARD_BY_ID[hand[cursor]];
    if (def) toast(`${def.name} (${def.cost}◆) — ${def.text} Enter to play.`);
    return;
  }
  if (/^[1-9]$/.test(key)) { const i = Number(key) - 1; if (i < hand.length) onHandClick(i); return; }
  if (key === "Enter") {
    if (selection?.kind === "hand-cursor") onHandClick(selection.index);
    else if (selection?.kind === "attacker") {
      const targets = attackTargets(state, "player");
      const hero = targets.find((t) => t.kind === "hero");
      onTarget(hero || targets[0]);
    } else endMyTurn();
  }
});

// ---------------------------------------------- screenshots & test rig --
// ?shot=title|battle|victory|defeat&seed=N renders a deterministic scene
// for the submission screenshots; window.__emberfall lets the headless
// playtest drive a full game through the real UI handlers.
function shotSetup() {
  const shot = params.get("shot");
  const seed = Number(params.get("seed") || 7);
  if (!shot) { show("title"); return; }
  if (shot === "title") { progress.unlocked = OPPONENTS.length - 1; opponentIndex = 2; show("title"); return; }
  startGame(2, "adept", seed);
  // Play several full rounds with the AI on both sides for a rich board.
  let guard = 0;
  while (state.turn < 6 && !state.winner && guard++ < 300) {
    const side = state.active;
    const action = aiNextAction(state, "adept", side);
    applyAiAction(state, action, side);
  }
  if (state.active !== "player" && !state.winner) endTurn(state, "ai");
  busy = false;
  state.events.length = 0;
  render();
  toast("Kael Thornveil plays Hollow Choir — two Venom rats join the court.");
  if (shot === "victory" || shot === "defeat") {
    stats = shot === "victory"
      ? { played: 12, attacks: 10, damage: 32 }
      : { played: 11, attacks: 8, damage: 19 };
    if (shot === "victory") { state.heroes.ai.hp = 0; state.winner = "player"; }
    else { state.heroes.player.hp = 0; state.winner = "ai"; }
    render();
    checkEnd();
  }
}

window.__emberfall = {
  state: () => state && JSON.parse(JSON.stringify({
    turn: state.turn, active: state.active, winner: state.winner,
    player: { hp: state.heroes.player.hp, ember: state.heroes.player.ember, hand: state.heroes.player.hand.length, board: state.heroes.player.board.length, deck: state.heroes.player.deck.length },
    ai: { hp: state.heroes.ai.hp, hand: state.heroes.ai.hand.length, board: state.heroes.ai.board.length, deck: state.heroes.ai.deck.length },
    busy, selection,
  })),
  start: (opp = 0, diff = "adept", seed = 42) => startGame(opp, diff, seed),
  // One full player turn through the same handlers a click would use:
  // play every affordable card (targeting sensibly), attack with every
  // ready unit (face unless a Guard blocks), then end the turn.
  autoTurn: async () => {
    let guard = 0;
    while (myTurn() && guard++ < 30) {
      const idx = state.heroes.player.hand.findIndex((_, i) => canPlay(state, "player", i));
      if (idx === -1) break;
      const def = CARD_BY_ID[state.heroes.player.hand[idx]];
      if (def.target && def.target !== "none") {
        const targets = validTargets(state, "player", def);
        const pick = def.target === "allyUnit"
          ? targets[0]
          : targets.find((t) => t.kind === "hero" && t.side === "ai") || targets[0];
        if (!pick) break;
        await playFromHand(idx, pick);
      } else await playFromHand(idx, null);
      if (state.winner) return;
    }
    guard = 0;
    while (myTurn() && guard++ < 20) {
      const ready = readyAttackers(state, "player");
      if (!ready.length) break;
      selection = { kind: "attacker", uid: ready[0].uid };
      render();
      const targets = attackTargets(state, "player");
      await onTarget(targets.find((t) => t.kind === "hero") || targets[0]);
      if (state.winner) return;
    }
    if (myTurn()) await endMyTurn();
  },
};

shotSetup();
