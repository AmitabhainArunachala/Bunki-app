import {bindLight, ramp, tint} from './light-field.mjs';

// A second sight of the commuter's five cars, this time from above.
// Seven bays and three split doors per coach, matching the Kyoto street.
const bays = [[16,68], [96,46], [154,88], [254,46], [312,88], [412,46], [466,32]];
const blue = tint(0x376d91), bluePaper = tint(0x447481), steel = tint(0x82a9c1);
const spruce = tint(0x207281), white = tint(0xd9f1ee);
const dark = tint(0x081222), lacquer = tint(0x172235), roof = tint(0x31445a);
const brass = tint(0xd19744), sun = tint(0xffb84d), glow = tint(0xffb145);
const glass = tint(0xffedbc, 1.16), door = tint(0xfff6dc, 1.18), sill = tint(0xc16e2b);
const lamp = tint(0xffecc7, 1.8), red = tint(0xff5635, 1.35);
const passenger = tint(0x271f26);

function express(s, p) {
  const {side, v, line, glow: light} = s;
  const visibility = ramp(.18, .425, p) * ramp(.08, .32, 1 - p);
  if (!visibility) return;
  s.alpha = visibility;

  const room = ramp(1.9, 7.3, s.inland);
  const spread = .92 + room * .27;
  const grade = .10 + p * .074;
  const bend = .025 + p * .015;
  const base = s.halfY + .91;
  const front = 2.04 - 3.53 * p;
  const height = .61;
  const pitch = height * 12.6 / 2.95;
  const body = height * 12.2 / 2.95;
  const moon = s.light ? bluePaper : blue;

  // The near cab is on the letter's side. The line banks down and away
  // into the empty part of the sky. No point is pegged to a star.
  const depth = u => .063 + .032 * (u + 2) + (.0068 - .0036 * room) * (u + 2) ** 2;
  const lateral = u => side * u * spread;
  const rail = (u, z) => (1 + z) * base + u * (grade + u * bend);
  const fade = u => ramp(-2.15, -.32, u) * ramp(0, 5.8, 16.2 - u);

  // Light reflected by the air below the windows, narrowing in the distance.
  for (let i = 4; i >= 0; i--) {
    const u = front + pitch * i + body * .5;
    const z = depth(u);
    const x = lateral(u), y = rail(u, z);
    light(x, y - .18, z + .08, 2.15, 1.14, moon, .122, 9);
    light(x, y - .29, z + .04, 1.48, .61, glow, .043, 6);
  }

  // Two wet rails. Foreshortening and the warm reflected patches move with
  // the coaches. Glints fall away before the rails vanish.
  for (let i = 0; i < 52; i++) {
    const a = -2.14 + .352 * i, b = a + .352;
    const za = depth(a), zb = depth(b);
    const xa = lateral(a), xb = lateral(b);
    const ya = rail(a, za) + .088, yb = rail(b, zb) + .088;
    const xOff = -.24 * side;
    const va = fade(a), vb = fade(b);
    const under = (.18 + .55 * ramp(-.19, .04, a - front)) * ramp(0, 6, 16 - a);
    line(xa + xOff, ya - .13, za + .03, xb + xOff, yb - .13, zb + .03,
      .034, .034, steel, .52 * va, .52 * vb);
    line(xa, ya + .024, za, xb, yb + .024, zb, .065, .065, dark, va, vb);
    line(xa, ya, za, xb, yb, zb, .021, .021, sun, va * under, vb * under);
    if (i % 3 === 1) {
      line(xa, ya + .018, za, xa + xOff, ya - .115, za + .03, .026, .023, steel, .37 * va);
    }
  }

  // Read the carriage in sections. Each is straight between its two wheel
  // sets. The coupled cars rotate separately along the bend.
  for (let i = 4; i >= 0; i--) {
    const first = front + pitch * i, last = first + body;
    const z0 = depth(first), dz = depth(last) - z0;
    const x0 = lateral(first), dx = lateral(last) - x0;
    const y0 = rail(first, z0), dy = rail(last, z0 + dz) - y0;
    const lean = Math.min(.22, .09 * dy / Math.abs(dx) + .033 * i);
    const cab = i === 0;
    s.alpha = visibility * (1 - .56 * ramp(3.8, 13.65, first + body * .5));
    function point(u, row, far, tint, a) {
      const x = x0 + dx * u + side * (lean * (1 - row) - far * .25);
      const y = y0 + dy * u + height * (row - 1) - far * .12;
      v(x, y, z0 + dz * u + far * .023, tint, a);
    }
    function panel(u0, u1, top, bottom, paint, lower = paint, opacity = 1) {
      point(u0, top, 0, paint, opacity); point(u1, top, 0, paint, opacity);
      point(u1, bottom, 0, lower, opacity); point(u0, bottom, 0, lower, opacity);
    }
    function deck(u0, u1, top, bottom, paint, lower) {
      point(u0, 0, top, paint, 1); point(u1, 0, top, paint, 1);
      point(u1, 0, bottom, lower, 1); point(u0, 0, bottom, lower, 1);
    }
    deck(0, 1, 1, 0, moon, roof);
    deck(.18, .71, .78, .23, steel, lacquer);
    deck(.74, .88, .76, .26, steel, lacquer);
    deck(0, 1, .99, .84, steel, moon);
    panel(.095, .245, .96, 1.15, dark);
    panel(.76, .91, .96, 1.15, dark);
    panel(0, 1, 0, 1, roof, dark);
    panel(.01, .99, .024, .061, steel, moon);
    panel(0, 1, .66, .763, spruce);
    panel(0, 1, .763, .797, brass);
    panel(.02, .98, .92, .965, roof);
    for (let j = 0; j < bays.length; j++) {
      const [start, span] = bays[j];
      const lo = (start + 3) / 512, hi = (start + span - 3) / 512;
      const isDoor = j % 2 === 1;
      const mid = (lo + hi) * .5;
      const top = isDoor ? .158 : .172;
      const bottom = isDoor ? .53 : .515;
      panel(lo - .007, hi + .007, top - .033, bottom + .04, dark);
      panel(lo, hi, top, bottom, isDoor ? door : glass, sill);
      panel(lo, hi, top, top + .068, glass);
      if (isDoor) {
        panel(mid - .006, mid + .006, .114, .93, lacquer);
      } else if (j !== 6 && i < 3) {
        const seat = mid + (j === 2 ? .018 : -.014);
        panel(seat - .012, seat + .012, .34, .43, passenger, passenger, .79);
        panel(seat - .021, seat + .021, .43, bottom, passenger, passenger, .76);
      }
    }
    if (cab) {
      const face = (l, r, a, b, paint, lower = paint) => {
        point(0, a, l, paint, 1); point(0, a, r, paint, 1);
        point(0, b, r, lower, 1); point(0, b, l, lower, 1);
      };
      face(0, 1, 0, 1, roof, dark);
      face(.045, .955, .08, .57, dark, moon);
      face(.1, .9, .16, .28, sun, brass);
      face(.05, .95, .66, .76, spruce, brass);
      for (const k of [.15, .83]) {
        const x = x0 + side * (lean * .27 - k * .25);
        const y = y0 - height * .27 - k * .12;
        light(x, y, z0, .29, .18, glow, .19);
        light(x, y, z0, .060, .052, lamp, .97, 4);
      }
    } else if (i === 4) {
      light(x0 + dx, y0 + dy - .17, z0 + dz, .186, .122, red, .54);
    }
  }

  // The cab throws a soft band of reflected warmth under the held ink.
  s.alpha = visibility;
  const x = lateral(front), z = depth(front), y = rail(front, z);
  light(x, y - .51, z, .93, .65, glow, .082, 10);
  light(x - .25 * side, y - .19, z, .72, .047, white, .28);
}

export function mountLight(THREE, mesh, capture) {
  return bindLight(THREE, mesh, capture, 'kyoto-night-train', express);
}
