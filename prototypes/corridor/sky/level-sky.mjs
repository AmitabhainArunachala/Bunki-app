import { LEVELS, levelCode } from '../modules/learning-level.mjs';

// A projection retains every original index. The camera, search, thread
// navigation, charts and the page opened from a star all address that index.
// Never filter the master table or renumber a word when changing levels.
export function projectSky(star, levels, value) {
  const code = levelCode(value);
  if (!code) return null;
  const band = Number(code.slice(1));
  const matches = i => levels[i] === band && !star.hid?.has(i);
  const words = star.words.map(row => row.filter(matches));
  const homed = star.homed.map(row => row.filter(matches));
  const eligible = Uint8Array.from(words, row => Number(row.length > 0));
  const counts = Uint16Array.from(star.cons || [], c =>
    c.members.reduce((n, k) => n + eligible[k], 0));
  return { code, band, words, homed, eligible, counts };
}

// The kana file has no JLPT field. Neither its occurrence count nor its
// screen position can substitute for one. Unrated words remain in All.
export function kanaBands(words, lookup) {
  return Uint8Array.from(words, ([word]) =>
    Number(levelCode(lookup?.(word)).slice(1)) || 0);
}

// Choose a legible opening for each grade from the actual sky. Prefer a
// figure with several *different* characters carrying graded words. A
// long list under a single star is a poor opening on a small phone.
export function gradeOpenings(star, levels, moonAngle) {
  const ranked = [];
  const families = star.cons.filter(c => c.tier <= 2 && c.figN >= 3);
  for (const code of [...LEVELS, '']) {
    const band = Number(code[1]);
    for (const c of families) {
      const angle = Math.atan2(c.C[0], c.C[2]);
      const vertical = Math.abs(c.C[1] / star.u - 12);
      if (vertical > 6 || Math.cos(angle - moonAngle) > Math.cos(.2)) continue;
      let coverage = 0, specificity = 0, anchors = 0, central = 0;
      for (const k of c.members.slice(0, c.figN)) {
        const row = star.homed[k];
        const count = code ? row.reduce((n, i) => n + Number(levels[i] === band), 0) : row.length;
        if (count) {
          anchors++;
          coverage += 1 + Math.min(count, 3) / 3;
          specificity += count / row.length;
          // The phone crops the sides and the lower band. Score the
          // central upper part of the real figure in its own sky units.
          const da = star.bx[k] * star.U - angle;
          const dx = Math.atan2(Math.sin(da), Math.cos(da)) / star.U;
          const dy = star.by[k] - 12;
          central += Math.max(0, 1 - Math.abs(dx) * .42)
            * Math.max(0, 1 - Math.abs(dy - 1.4) * .36) * Math.min(1, star.mag[k] + .35);
        }
      }
      if (anchors < 3) continue;
      const score = coverage / Math.sqrt(c.figN) + 4 * specificity / c.figN - vertical / 3 + 3 * central;
      ranked.push({ code, id: c.i, score });
    }
  }
  // Distinct homes make two adjacent stops legible even if a family has
  // words in both. A small corpus can fall back to its own best match.
  ranked.sort((a, b) => b.score - a.score || a.id - b.id);
  const homes = new Map(), used = new Set();
  for (const { code, id } of ranked) {
    if (!code || homes.has(code) || used.has(id)) continue;
    homes.set(code, id);
    used.add(id);
  }
  const mixed = ranked.find(r => !r.code && !used.has(r.id));
  if (mixed) homes.set('', mixed.id);
  for (const { code, id } of ranked) if (!homes.has(code)) homes.set(code, id);
  return homes;
}
