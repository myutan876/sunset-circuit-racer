// Sunset Circuit GP — bootstrap, loop and the DOM around the canvas.
// Wires the race, the renderer, input and sound together, owns the HUD and
// the menus, and offers ?scene= / ?autodrive= hooks so screenshots and
// tests can jump the game to a lively moment.

import { CAR_DEFS, COLOURS, TOTAL_LAPS } from './config.js';
import { Track } from './track.js';
import { AiDriver } from './car.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';

const canvas = document.getElementById('game');
const track = new Track();
const renderer = new Renderer(canvas);
const input = new Input();
const sound = new SoundEngine();

let race = new Race(track, 0);
let autoDriver = null;
let lastTime = performance.now();
let lastCountdownShown = '';
let lastBumpAt = -1;
let paused = false;

const params = new URLSearchParams(location.search);
const autodrive = params.get('autodrive') === '1';
const scene = params.get('scene') || '';

// --- DOM helpers ---------------------------------------------------------

const $ = (id) => document.getElementById(id);
const hud = $('hud');
const lapEl = $('lap');
const posEl = $('pos');
const timeEl = $('time');
const bestEl = $('best');
const speedEl = $('speed');
const speedUnit = $('speed-unit');
const warnEl = $('warn');
const titleEl = $('title-screen');
const resultEl = $('result-screen');
const resultRows = $('result-rows');
const minimap = $('minimap');
const minimapCtx = minimap.getContext('2d');
const carButtons = [...document.querySelectorAll('.car-pick')];

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function setText(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

// --- Menus ---------------------------------------------------------------

function showTitle() {
  titleEl.classList.remove('hidden');
  resultEl.classList.add('hidden');
  hud.classList.add('hidden');
}

function showHud() {
  titleEl.classList.add('hidden');
  resultEl.classList.add('hidden');
  hud.classList.remove('hidden');
}

function showResults() {
  const { order } = race.positions();
  resultRows.innerHTML = '';
  order.forEach((car, i) => {
    const row = document.createElement('div');
    row.className = 'result-row' + (car.isPlayer ? ' you' : '');
    const name = car.isPlayer ? `YOU — ${car.def.name}` : `${car.driverName} — ${car.def.name}`;
    const time = car.finishTime !== null ? fmtTime(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
    row.innerHTML = `<span class="r-pos">${i + 1}</span><span class="r-name">${name}</span><span class="r-best">Best ${fmtTime(car.bestLap)}</span><span class="r-time">${time}</span>`;
    resultRows.appendChild(row);
  });
  resultEl.classList.remove('hidden');
  hud.classList.add('hidden');
}

function pickCar(index) {
  race.changePlayerCar(index);
  carButtons.forEach((b, i) => b.classList.toggle('selected', i === index));
}

carButtons.forEach((button) => {
  button.addEventListener('click', () => {
    sound.ensure();
    pickCar(Number(button.dataset.car));
  });
});

$('start-btn').addEventListener('click', () => {
  sound.ensure();
  race.startCountdown();
  showHud();
  lastCountdownShown = '';
});

$('restart-btn').addEventListener('click', () => {
  sound.ensure();
  race.resetToTitle();
  race.startCountdown();
  showHud();
  lastCountdownShown = '';
});

$('title-btn').addEventListener('click', () => {
  race.resetToTitle();
  showTitle();
});

$('mute-btn').addEventListener('click', () => {
  sound.ensure();
  const muted = sound.toggleMute();
  $('mute-btn').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
});

// --- Race flow -----------------------------------------------------------

function playerInput() {
  if (autodrive) {
    if (!autoDriver) autoDriver = new AiDriver(0.985, 0.9);
    return autoDriver.drive(race.player, track, race.time, 1 / 60, race.cars);
  }
  const raw = input.drive();
  // Down is brake while moving, reverse from a standstill.
  return {
    throttle: raw.throttle,
    brake: raw.brake,
    steer: raw.steer,
  };
}

function updateHud() {
  const player = race.player;
  const { rank } = race.positions();
  setText(lapEl, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`);
  setText(posEl, `${rank.get(player)}${ordinal(rank.get(player))} / ${race.cars.length}`);
  setText(timeEl, fmtTime(race.time));
  setText(bestEl, `BEST ${fmtTime(player.bestLap)}`);
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  setText(speedEl, String(kmh));
  setText(speedUnit, 'km/h');
  // Wrong-way warning: facing the road backwards while moving.
  const roadHeading = track.headingAt(player.nearestIndex);
  let diff = roadHeading - player.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const wrongWay = Math.abs(diff) > 1.9 && Math.abs(player.speed) > 40;
  warnEl.classList.toggle('hidden', !wrongWay);
}

function ordinal(n) {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

// --- Screenshot scenes ---------------------------------------------------
// ?scene=start shows the countdown on the grid, ?scene=race jumps into a
// mid-race fight, ?scene=finish shows the results board. All of it is the
// game itself, fast-forwarded with its own physics.

function jumpToScene() {
  if (scene === 'start') {
    race.startCountdown();
    showHud();
    return;
  }
  if (scene === 'race' || scene === 'finish') {
    race.startCountdown();
    race.state = 'racing';
    race.time = 0;
    for (const car of race.cars) car.lapStart = 0;
    showHud();
    const targetSeconds = scene === 'race' ? 26 : 400;
    const step = 1 / 60;
    let guard = 0;
    while (race.state === 'racing' && race.time < targetSeconds && guard < 60 * 500) {
      race.step(step, playerInput());
      guard++;
    }
    if (race.state === 'finished') showResults();
    return;
  }
}

// --- Main loop -----------------------------------------------------------

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (input.tapped('escape')) {
    if (race.state === 'racing' || race.state === 'countdown') {
      race.resetToTitle();
      showTitle();
    }
  }
  if (input.tapped('m')) {
    sound.ensure();
    $('mute-btn').textContent = sound.toggleMute() ? '🔇 Sound off' : '🔊 Sound on';
  }

  const wasState = race.state;
  if (!paused) race.step(dt, playerInput());

  // Countdown beeps on each number change.
  if (race.state === 'countdown' && race.countdownShown !== lastCountdownShown) {
    lastCountdownShown = race.countdownShown;
    sound.countdownTick(race.countdownShown === 'GO!');
  }
  if (race.state === 'racing' && wasState === 'countdown') {
    sound.countdownTick(true);
  }
  if (race.state === 'finished' && wasState === 'racing') {
    sound.fanfare();
    showResults();
  }

  // Smoke, skids and sound follow the cars.
  const player = race.player;
  if (race.state === 'racing') {
    if (player.drifting) {
      const backX = player.x - Math.cos(player.heading) * 14;
      const backY = player.y - Math.sin(player.heading) * 14;
      renderer.addSkid(backX, backY, player.heading);
      renderer.addSmoke(backX, backY, '#e8e4d2');
    }
    if (player.offRoad && Math.abs(player.speed) > 60) {
      renderer.addSmoke(player.x, player.y, '#c9a86a');
    }
    if (race.lastBump && race.lastBump.at !== lastBumpAt) {
      lastBumpAt = race.lastBump.at;
      sound.bump();
    }
    sound.setEngine(player.speed, player.def.topSpeed, true);
    sound.setScrape(player.drifting);
  } else {
    sound.setEngine(0, player.def.topSpeed, false);
    sound.setScrape(false);
  }
  renderer.update(dt);

  const countdownText = race.state === 'countdown' ? race.countdownShown : '';
  renderer.render(track, race, race.cars, countdownText);
  renderer.drawMinimap(minimapCtx, track, race.cars, 0, 0, minimap.width, minimap.height);
  if (race.state === 'racing' || race.state === 'finished') updateHud();

  requestAnimationFrame(frame);
}

// --- Boot ----------------------------------------------------------------

pickCar(0);
showTitle();
jumpToScene();
requestAnimationFrame(frame);

// Test hook: the playtest reads the race through here.
window.__game = {
  get state() {
    return race.state;
  },
  get player() {
    return {
      x: race.player.x,
      y: race.player.y,
      speed: race.player.speed,
      lap: race.player.lap,
      progress: race.player.progress,
      finished: race.player.finished,
    };
  },
  get time() {
    return race.time;
  },
  start() {
    race.startCountdown();
    showHud();
  },
};
