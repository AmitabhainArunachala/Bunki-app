import * as THREE from 'three';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Clean 3D Architectural AABB Collision Registry & Smooth Slide Resolver.
 * Every Kyoto hero building, secondary building, crossing flank, and viaduct
 * registers its physical bounds here so the camera slides smoothly along walls
 * and roofs — mathematically impossible to walk or fly inside buildings!
 */
export function createCityColliderSystem() {
  const boxes = [];

  function addBox(minX, maxX, minY, maxY, minZ, maxZ, tag = 'building') {
    if (minX > maxX) [minX, maxX] = [maxX, minX];
    if (minY > maxY) [minY, maxY] = [maxY, minY];
    if (minZ > maxZ) [minZ, maxZ] = [maxZ, minZ];
    boxes.push({ minX, maxX, minY, maxY, minZ, maxZ, tag });
  }

  function addCenteredBox(cx, cy, cz, sx, sy, sz, tag = 'building') {
    addBox(
      cx - sx * 0.5, cx + sx * 0.5,
      cy - sy * 0.5, cy + sy * 0.5,
      cz - sz * 0.5, cz + sz * 0.5,
      tag
    );
  }

  // Push a sphere (center = pt, radius = r) cleanly out of all overlapping AABBs (3 smooth slide iterations).
  function resolvePoint(pt, radius = 0.92, floorY = 1.48) {
    let hit = false;
    if (pt.y < floorY) {
      pt.y = floorY;
      hit = true;
    }

    // Fast skip when well above the Kyoto skyline & viaduct
    if (pt.y > 76) return hit;

    const rSq = radius * radius;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        // Broad-phase reject
        if (
          pt.x + radius <= b.minX || pt.x - radius >= b.maxX ||
          pt.y + radius <= b.minY || pt.y - radius >= b.maxY ||
          pt.z + radius <= b.minZ || pt.z - radius >= b.maxZ
        ) continue;

        const cx = clamp(pt.x, b.minX, b.maxX);
        const cy = clamp(pt.y, b.minY, b.maxY);
        const cz = clamp(pt.z, b.minZ, b.maxZ);

        const dx = pt.x - cx;
        const dy = pt.y - cy;
        const dz = pt.z - cz;
        const dSq = dx * dx + dy * dy + dz * dz;

        if (dSq === 0) {
          // Point center is strictly inside the box — push out along shallowest axis!
          const penL = pt.x - b.minX;
          const penR = b.maxX - pt.x;
          const penB = pt.y - b.minY;
          const penT = b.maxY - pt.y;
          const penN = pt.z - b.minZ;
          const penF = b.maxZ - pt.z;
          const minPen = Math.min(penL, penR, penT, penN, penF, b.tag === 'viaduct' ? penB : Infinity);
          if (minPen === penL) pt.x = b.minX - radius;
          else if (minPen === penR) pt.x = b.maxX + radius;
          else if (minPen === penT) pt.y = b.maxY + radius;
          else if (minPen === penB) pt.y = Math.max(floorY, b.minY - radius);
          else if (minPen === penN) pt.z = b.minZ - radius;
          else pt.z = b.maxZ + radius;
          moved = true;
          hit = true;
        } else if (dSq < rSq) {
          const d = Math.sqrt(dSq);
          const push = radius - d;
          pt.x += (dx / d) * push;
          pt.y += (dy / d) * push;
          pt.z += (dz / d) * push;
          if (pt.y < floorY) pt.y = floorY;
          moved = true;
          hit = true;
        }
      }
      if (!moved) break;
    }
    return hit;
  }

  function isPointClear(x, y, z, radius = 0.95) {
    const tmp = new THREE.Vector3(x, y, z);
    const beforeX = tmp.x, beforeY = tmp.y, beforeZ = tmp.z;
    resolvePoint(tmp, radius, 0.5);
    return Math.hypot(tmp.x - beforeX, tmp.y - beforeY, tmp.z - beforeZ) < 0.05;
  }

  return {
    boxes,
    addBox,
    addCenteredBox,
    resolvePoint,
    isPointClear,
  };
}
