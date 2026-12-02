// Sunset Circuit GP — keyboard and mouse.
// Arrow keys and WASD drive; the mouse works the menus. Held keys are
// tracked as a set so the game reads them once per physics step.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    };
    this.onKeyUp = (e) => {
      this.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // True once for a key pressed since the last read, then cleared.
  tapped(...names) {
    for (const n of names) {
      if (this.pressed.has(n)) {
        this.pressed.delete(n);
        return true;
      }
    }
    return false;
  }

  // Driving input for one step: throttle -1..1, brake 0..1, steer -1..1.
  drive() {
    const up = this.held('arrowup', 'w');
    const down = this.held('arrowdown', 's');
    const left = this.held('arrowleft', 'a');
    const right = this.held('arrowright', 'd');
    return {
      throttle: up ? 1 : down ? -1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
    };
  }

  // The down arrow is both brake and reverse: hold it at a stop to back up.
  // drive() already maps it to throttle -1, and the physics caps reverse.
  clearPressed() {
    this.pressed.clear();
  }
}
