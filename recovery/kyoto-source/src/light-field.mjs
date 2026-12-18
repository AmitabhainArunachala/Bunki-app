// Private motion audition. All measurements supplied by the existing paint tick.
// One indexed, source-over surface per moving letter, attached BELOW its ink.
export const clamp = x => Math.max(0, Math.min(1, x));
export const ramp = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const tau = Math.PI * 2;

// Palette authored in sRGB. The half-float composer blends in linear light.
export function tint(hex, exposure = 1) {
  const channel = n => {
    const c = (n & 255) / 255;
    return exposure * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  };
  return [channel(hex >> 16), channel(hex >> 8), channel(hex)];
}

const inkNight = tint(0x061124);
const vellum = tint(0xffdf99);
const gold = tint(0xffae4a);
const maxFacets = 1024;

function surface(T, parent, name, capture) {
  const geometry = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(maxFacets * 12), 3);
  const rgba = new T.BufferAttribute(new Float32Array(maxFacets * 16), 4);
  pos.setUsage(T.DynamicDrawUsage);
  rgba.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('color', rgba);
  const indices = new Uint16Array(maxFacets * 6);
  for (let i = 0, j = 0; i < indices.length; i += 6, j += 4) {
    indices[i] = j; indices[i + 1] = j + 1; indices[i + 2] = j + 2;
    indices[i + 3] = j; indices[i + 4] = j + 2; indices[i + 5] = j + 3;
  }
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  const material = new T.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false,
    fog: false, toneMapped: false, side: T.DoubleSide, forceSinglePass: true,
    blending: T.NormalBlending
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = parent.renderOrder - 1;
  mesh.layers.set(0);          // Kyoto's mirror camera only renders layer 1
  mesh.raycast = () => {};
  mesh.name = name;
  parent.add(mesh);

  const value = new T.Color(capture.color || '#ffe4b8');
  const darkInk = .2126 * value.r + .7152 * value.g + .0722 * value.b < .22;
  const field = {
    side: capture.x < capture.width * .5 ? 1 : -1,
    darkInk, v, line, glow, alpha: 1
  };
  let n = 0;
  let cx, cy, right, top, bottom, unit;

  // Unit is one projected em. z is excess depth along the captured eye ray,
  // in multiples of the ink depth. Projection shrinks x and y by 1 / (1 + z).
  function v(x, y, z, color, alpha = 1) {
    const size = unit / (1 + z);
    const px = cx + x * size, py = cy + y * size;
    const fade = ramp(0, 18, Math.min(px - 19, right - px, py - top, bottom - py));
    const i = n * 3, j = n * 4;
    pos.array[i] = x; pos.array[i + 1] = y; pos.array[i + 2] = z;
    rgba.array[j] = color[0]; rgba.array[j + 1] = color[1]; rgba.array[j + 2] = color[2];
    rgba.array[j + 3] = clamp(alpha * field.alpha * fade);
    n++;
  }

  // Tapered section with a separate depth for each end.
  function line(x0, y0, z0, x1, y1, z1, w0, w1, color, a0, a1 = a0) {
    const dx = x1 - x0, dy = y1 - y0;
    const k = .5 / Math.max(1e-6, Math.sqrt(dx * dx + dy * dy));
    const nx = -dy * k, ny = dx * k;
    v(x0 - nx * w0, y0 - ny * w0, z0, color, a0);
    v(x1 - nx * w1, y1 - ny * w1, z1, color, a1);
    v(x1 + nx * w1, y1 + ny * w1, z1, color, a1);
    v(x0 + nx * w0, y0 + ny * w0, z0, color, a0);
  }

  function glow(x, y, z, rx, ry, color, a, segments = 6) {
    for (let i = 0; i < segments; i++) {
      v(x, y, z, color, a);
      for (let j = 0; j < 3; j++) {
        const angle = tau * (i + j * .5) / segments;
        v(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry, z, color, 0);
      }
    }
  }

  function paint(f, width, height, p, look, draw) {
    n = 0;
    const {a, b, c, d, depth} = f;
    const det = a * d - b * c;
    cx = f.x; cy = f.y;
    right = width - 3;
    top = Math.min(height * .22, width <= 820 ? 100 : 65);
    bottom = height - Math.min(height * .22, width <= 820 ? 144 : 93);
    unit = Math.min(58, width / 6.2, Math.max(24, Math.sqrt(det)));
    const x = cx - width * .5, y = cy - height * .5;

    // Undo the skew ONLY for the artwork. The parent's makeInkPlane matrix
    // remains the sole source of eye position, zoom, fov and projected origin.
    mesh.matrix.set(
      d * unit / det, -c * unit / det, (d * x - c * y) / det, 0,
      b * unit / det, -a * unit / det, (b * x - a * y) / det, 0,
      0, 0, -depth, 0,
      0, 0, 0, 1
    );
    mesh.matrixWorldNeedsUpdate = true;
    field.halfX = .5 * (Math.abs(a) + Math.abs(c)) / unit;
    field.halfY = .5 * (Math.abs(b) + Math.abs(d)) / unit;
    field.inland = (field.side < 0 ? cx - 26 : width - cx - 7) / unit;
    field.unit = unit;
    field.light = ['hokusai', 'iwa', 'akafuji', 'shu', 'keyblock', 'rokusho'].includes(look);
    field.alpha = 1;
    draw(field, p);

    // The street supplies both soot on paper and ivory on timber. Keep
    // their actual pigment. Borrow diffuse light only where needed to read.
    field.alpha = ramp(0, .065, p) * ramp(0, .022, 1 - p);
    const rx = Math.max(.35, field.halfX), ry = Math.max(.35, field.halfY);
    if (darkInk) {
      glow(0, ry * .12, .018, rx * 2.20, ry * 2.14, gold, .72, 14);
      glow(0, 0, .015, rx * 1.98, ry * 2.02, vellum, .99, 14);
    } else {
      glow(0, 0, .018, rx * 2.17, ry * 2.25, inkNight, .86, 14);
    }
    if (n > maxFacets * 4 || n % 4) throw new RangeError('Invalid geometry in ' + name);
    geometry.setDrawRange(0, n * 1.5);
    for (const buffer of [pos, rgba]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, n * buffer.itemSize);
      buffer.needsUpdate = true;
    }
    mesh.visible = n > 0;
  }

  return {
    paint,
    release() {
      mesh.visible = false;
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    }
  };
}

export function bindLight(T, parent, capture, name, draw) {
  let sheet = null;
  let disposed = false;
  function clear() {
    sheet?.release();
    sheet = null;
  }
  return {
    paint(frame, width, height, p, still, look) {
      if (disposed) return;
      if (still || !parent.visible || !(p > 0 && p < 1) || !frame ||
          !(width > 0 && height > 0 && frame.depth > 0) ||
          ![frame.x, frame.y, frame.a, frame.b, frame.c, frame.d, frame.depth, width, height].every(Number.isFinite) ||
          !(frame.a * frame.d - frame.b * frame.c > 1e-9)) {
        clear();
        return;
      }
      sheet ??= surface(T, parent, name, capture);
      sheet.paint(frame, width, height, p, look, draw);
    },
    dispose() { clear(); disposed = true; }
  };
}
