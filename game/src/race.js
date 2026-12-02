// Sunset Circuit GP — the race itself.
// Owns the state machine (title, countdown, racing, finished), lap counting,
// positions, timing and the starting grid. The cars' motion lives in car.js.

import { AI_DEFS, CAR_DEFS, TOTAL_LAPS } from './config.js';
import { AiDriver, Car } from './car.js';

export const RACE_STATES = ['title', 'countdown', 'racing', 'finished'];

export class Race {
  constructor(track, playerDefIndex) {
    this.track = track;
    this.state = 'title';
    this.time = 0;
    this.countdown = 0;
    this.countdownShown = '';
    this.cars = [];
    this.playerDefIndex = playerDefIndex;
    this.results = [];
    this.message = '';
    this.buildField(playerDefIndex);
  }

  buildField(playerDefIndex) {
    this.cars = [];
    const player = new Car(playerDefIndex, true);
    this.cars.push(player);
    this.player = player;
    this.drivers = new Map();
    for (const ai of AI_DEFS) {
      const car = new Car(ai.def, false);
      car.driverName = ai.name;
      this.cars.push(car);
      this.drivers.set(car, new AiDriver(ai.skill, ai.aggression));
    }
    this.placeOnGrid();
  }

  // Two rows of two on the start straight, player at the back — the field
  // stays close and the opening lap is a fight, not a procession.
  placeOnGrid() {
    const start = this.track.startPoint();
    const heading = this.track.startHeading();
    const back = [-Math.cos(heading), -Math.sin(heading)];
    const side = [-Math.sin(heading), Math.cos(heading)];
    const slots = [
      [0, -24],
      [0, 24],
      [34, -24],
      [34, 24],
    ];
    this.cars.forEach((car, i) => {
      const [along, across] = slots[i];
      const x = start[0] + back[0] * along + side[0] * across;
      const y = start[1] + back[1] * along + side[1] * across;
      car.placeAt(x, y, heading);
      const near = this.track.nearest(x, y, 0);
      car.nearestIndex = near.index;
      car.progress = this.track.distanceAt(near.index);
      car.lap = 1;
      car.raceDistance = 0;
      car.travelled = 0;
      car.finished = false;
      car.finishTime = null;
      car.bestLap = null;
      car.lapStart = 0;
    });
  }

  // The player picked a different car on the title screen.
  changePlayerCar(defIndex) {
    this.playerDefIndex = defIndex;
    this.buildField(defIndex);
  }

  startCountdown() {
    this.state = 'countdown';
    this.countdown = 3.6;
    this.countdownShown = '3';
    this.time = 0;
    this.placeOnGrid();
  }

  // A car crosses the line when its progress wraps from near the end of
  // the lap back to near the start while moving forward. The distance
  // travelled since the last counted crossing must pass halfway first:
  // the grid sits just behind the line, so the opening crossing is not a
  // lap, and a car that spins or reverses cannot farm laps.
  updateLap(car, prevProgress) {
    const lapLen = this.track.length;
    if (prevProgress > lapLen * 0.85 && car.progress < lapLen * 0.15 && car.travelled > lapLen * 0.5) {
      car.lap += 1;
      car.travelled = 0;
      const lapTime = this.time - car.lapStart;
      car.lastLapTime = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = this.time;
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = this.time;
        car.lap = TOTAL_LAPS;
        this.results.push(car);
      }
      return true;
    }
    return false;
  }

  // Rank by laps completed, then distance along the current lap. A finished
  // car keeps its finishing order.
  positions() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      const da = (a.lap - 1) * this.track.length + a.progress;
      const db = (b.lap - 1) * this.track.length + b.progress;
      return db - da;
    });
    const rank = new Map();
    order.forEach((car, i) => rank.set(car, i + 1));
    return { order, rank };
  }

  step(dt, playerInput) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const shown = this.countdown > 2.6 ? '3' : this.countdown > 1.6 ? '2' : this.countdown > 0.6 ? '1' : 'GO!';
      if (shown !== this.countdownShown) this.countdownShown = shown;
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.time = 0;
        for (const car of this.cars) car.lapStart = 0;
      }
      return;
    }
    if (this.state !== 'racing') return;

    this.time += dt;
    const prev = new Map(this.cars.map((c) => [c, c.progress]));

    // Player first, then each AI with its own brain.
    this.player.step(dt, playerInput, this.track);
    for (const car of this.cars) {
      if (car.isPlayer) continue;
      const driver = this.drivers.get(car);
      const input = driver.drive(car, this.track, this.time, dt, this.cars);
      car.step(dt, input, this.track);
    }

    // Bumps: every pair, once per step.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const hit = this.cars[i].collideWith(this.cars[j]);
        if (hit > 0) {
          this.lastBump = { at: this.time, cars: [this.cars[i], this.cars[j]] };
        }
      }
    }

    for (const car of this.cars) {
      // Forward distance since the last step, for lap counting. A jump
      // backwards (reversing, or a snap after a bump) adds nothing.
      const delta = (car.progress - prev.get(car) + this.track.length) % this.track.length;
      if (delta < this.track.length / 2) car.travelled += delta;
      this.updateLap(car, prev.get(car));
      car.raceDistance = (car.lap - 1) * this.track.length + car.progress;
    }

    if (this.player.finished && this.state === 'racing') {
      this.state = 'finished';
      // The AI keeps its order by race distance at the moment the player
      // crosses the line, so the result board is final.
      const { order } = this.positions();
      this.results = order;
    }
  }

  resetToTitle() {
    this.state = 'title';
    this.time = 0;
    this.results = [];
    this.placeOnGrid();
  }
}
