// Sunset Circuit GP — one racing car.
// Holds a car's motion (arcade physics with drift and off-road loss) and,
// for the AI field, the steering brain that chases the centreline.

import { CAR_DEFS, PHYSICS } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Car {
  constructor(defIndex, isPlayer) {
    const def = CAR_DEFS[defIndex];
    this.def = def;
    this.isPlayer = isPlayer;
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    this.speed = 0;
    this.steer = 0;
    this.drifting = false;
    this.offRoad = false;
    this.skid = 0;
    // Race bookkeeping, owned by race.js through these fields.
    this.lap = 1;
    this.progress = 0;
    this.raceDistance = 0;
    this.nearestIndex = 0;
    this.finished = false;
    this.finishTime = null;
    this.lastLapTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.travelled = 0;
    this.wrongWay = false;
  }

  placeAt(x, y, heading) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.speed = 0;
    this.steer = 0;
  }

  // One physics step. Input: throttle -1..1, brake 0..1, steer -1..1.
  // Returns true while the tyres are sliding (for smoke and sound).
  step(dt, input, track) {
    const def = this.def;
    const p = PHYSICS;

    // Longitudinal: engine, brakes, drag.
    if (input.throttle > 0) {
      this.speed += p.engineAccel * def.accel / 235 * input.throttle * dt;
    }
    if (input.brake > 0) {
      this.speed -= p.brakeAccel * input.brake * dt;
    }
    if (input.throttle < 0) {
      this.speed += p.reverseAccel * input.throttle * dt;
    }
    this.speed -= this.speed * p.drag * dt;
    this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), p.rollingDrag * dt);

    const top = def.topSpeed * (this.offRoad ? p.offTrackGrip : 1);
    if (this.speed > top) this.speed = Math.max(top, this.speed - 320 * dt);
    if (this.speed < -p.maxReverse) this.speed = -p.maxReverse;
    if (Math.abs(this.speed) < 2 && input.throttle === 0) this.speed = 0;

    // Steering: sharper at low speed, softer flat-out, and a slide when
    // the wheel is cranked at speed — that slide is the drift.
    const speedFactor = clamp(Math.abs(this.speed) / 220, 0, 1);
    const steerAuthority = p.steerRate * (1 - p.steerAtSpeed * speedFactor);
    const targetSteer = input.steer * steerAuthority;
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 9);

    const hardTurn = Math.abs(input.steer) > p.driftThreshold && Math.abs(this.speed) > 150;
    this.drifting = hardTurn;
    const grip = this.drifting ? p.driftGripLoss : 1;
    this.heading += this.steer * grip * dt * (this.speed >= 0 ? 1 : -1);
    if (this.drifting) {
      // A drifting car keeps some of its old direction: the tail steps out.
      this.heading += input.steer * 0.35 * dt * (this.speed >= 0 ? 1 : -1);
      this.speed *= 1 - 0.12 * dt;
    }

    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;

    // Where am I on the circuit, and am I still on the road?
    const near = track.nearest(this.x, this.y, this.nearestIndex);
    this.nearestIndex = near.index;
    this.offRoad = near.distance > 56;
    if (this.offRoad) {
      this.speed *= 1 - p.offTrackDrag * dt * 0.35;
      this.skid = 0;
    }
    this.progress = track.distanceAt(near.index);
    return this.drifting;
  }

  // A gentle shove apart when two cars overlap, plus a speed trade so a
  // bump costs both cars a little momentum. Returns the overlap depth.
  collideWith(other) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const min = 30;
    if (d >= min || d === 0) return 0;
    const push = (min - d) / 2;
    const nx = dx / d;
    const ny = dy / d;
    this.x -= nx * push;
    this.y -= ny * push;
    other.x += nx * push;
    other.y += ny * push;
    const exchange = (this.speed - other.speed) * 0.25;
    this.speed -= exchange;
    other.speed += exchange;
    this.speed *= 0.985;
    other.speed *= 0.985;
    return min - d;
  }
}

// --- The AI driver -------------------------------------------------------

export class AiDriver {
  constructor(skill, aggression) {
    this.skill = skill;
    this.aggression = aggression;
    this.targetLateral = 0;
    this.retargetIn = 0;
    this.wobble = 0;
  }

  // Steers toward a point ahead on the centreline, braking for corners.
  // `now` is the race clock, used to re-pick a racing line now and then.
  drive(car, track, now, dt, rivals) {
    this.retargetIn -= dt;
    if (this.retargetIn <= 0) {
      // Pick a fresh line through the next corner: inside for the brave.
      this.targetLateral = (Math.random() * 2 - 1) * 26 * this.aggression;
      this.retargetIn = 2.5 + Math.random() * 3;
    }
    const ahead = 26 + Math.abs(car.speed) * 0.16;
    const lookIndex = Math.round(car.nearestIndex + ahead) % track.count;
    const [tx, ty] = track.pointAt(lookIndex, this.targetLateral);

    // Don't ram the car ahead: lift off when close behind a slower rival.
    let blocked = false;
    for (const rival of rivals) {
      if (rival === car || rival.finished) continue;
      const dx = rival.x - car.x;
      const dy = rival.y - car.y;
      const along = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
      const side = Math.abs(-dx * Math.sin(car.heading) + dy * Math.cos(car.heading));
      if (along > 0 && along < 70 && side < 26) {
        blocked = true;
        // Swerve a touch to the side with more room.
        this.targetLateral = side < 13 ? -20 : 20;
        break;
      }
    }

    const want = Math.atan2(ty - car.y, tx - car.x);
    const turn = angleDelta(car.heading, want);
    const steer = clamp(turn * 2.4, -1, 1);

    // Brake for the corner ahead: the sharper it is, the earlier.
    const corner = track.cornerAhead(car.nearestIndex, Math.round(30 + Math.abs(car.speed) * 0.2));
    const cornerSpeed = 335 - corner * 210;
    const targetSpeed = cornerSpeed * this.skill;
    let throttle = 1;
    let brake = 0;
    if (car.speed > targetSpeed) {
      throttle = 0;
      brake = clamp((car.speed - targetSpeed) / 60, 0, 1);
    }
    if (blocked && car.speed > 120) {
      throttle = 0;
      brake = Math.max(brake, 0.35);
    }
    // A slow car after a bump: reverse briefly to get unstuck.
    if (Math.abs(car.speed) < 8 && now - (this.stuckSince ?? now) > 1.2) {
      throttle = -0.7;
    }
    if (Math.abs(car.speed) < 8) {
      this.stuckSince = this.stuckSince ?? now;
    } else {
      this.stuckSince = null;
    }
    return { throttle, brake, steer };
  }
}
