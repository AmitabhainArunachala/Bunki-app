/**
 * The door to the new sky: one switch.
 *
 * The new sky's word data is private, so this repository does not carry it. Here the switch is off (NIGHT is null) and
 * the sky room opens today's sky. The whole build (scripts/build-whole.mjs) lays the new sky's files beside the site and
 * writes its own copy of this one file with the switch on. Nothing patches the page when it is served: the mount
 * (mount.mjs) reads the switch and, where it is on, lets the new sky into the sky room in place of today's.
 *
 * The switch names a folder at the top of the same origin and files inside it, by name only. A switch that names
 * anything else (another origin, a path that climbs out, a file of another kind) counts as off.
 */
export const NIGHT = null;

const FOLDER = /^\/[a-z0-9_-]+\/$/u;
const FILE = /^(?:[a-z0-9][a-z0-9_-]*\/)+[a-z0-9][a-z0-9._-]*\.(?:mjs|css|webp)$/u;
const named = (list, kind) =>
  Array.isArray(list) && list.every((name) => typeof name === 'string' && FILE.test(name) && name.endsWith(kind));

/** What the door opens, as addresses on this origin (`street`: the new street's opening picture, for a wide and for a
 * tall screen): null when the build carries no new sky or the switch is not sound. */
export function nightPlan(night = NIGHT) {
  if (!night || typeof night !== 'object') return null;
  const { base, bridge, styles = [], modules = [], pictures = [], street = null } = night;
  if (typeof base !== 'string' || !FOLDER.test(base)) return null;
  if (!named([bridge], '.mjs') || !named(styles, '.css') || !named(modules, '.mjs') || !named(pictures, '.webp'))
    return null;
  if (street && !named([street.wide, street.tall], '.webp')) return null;
  const at = (name) => base + name;
  return {
    bridge: at(bridge),
    styles: styles.map(at),
    modules: modules.map(at),
    pictures: pictures.map(at),
    ...(street && { street: { wide: at(street.wide), tall: at(street.tall) } }),
  };
}

const laid = new WeakMap(); // page → { sheets, parts }

/** Lay the new sky's style sheets, its pictures' early fetch and its helper modules into the page, once. The promise is
 * the style sheets': it is kept when every one is there and broken by the first that does not come, because the new sky
 * without one of them is a broken picture. The pictures and helpers may be missing; the sky stands without them. */
export function layNight(doc, plan) {
  const before = laid.get(doc);
  if (before) return before.sheets;
  const parts = [];
  const add = (tag, set) => {
    const part = Object.assign(doc.createElement(tag), set);
    parts.push(part);
    doc.head.append(part);
  };
  const sheets = Promise.all(
    plan.styles.map(
      (href) =>
        new Promise((there, missing) => {
          add('link', { rel: 'stylesheet', href, onload: there, onerror: () => missing(new Error(`${href} did not come`)) });
        }),
    ),
  );
  // (a page that opened on the night has already asked for its pictures, with everything else of its first seconds)
  if (!doc.defaultView?.__bunkiEarly)
    for (const href of plan.pictures) add('link', { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href });
  for (const src of plan.modules) add('script', { type: 'module', src });
  laid.set(doc, { sheets, parts });
  return sheets;
}

/** Take what was laid out of the page again: today's sky then stands under its own sheets only. */
export function liftNight(doc) {
  for (const part of laid.get(doc)?.parts || []) part.remove();
  laid.delete(doc);
}
