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

/** What the door opens, as addresses on this origin: null when the build carries no new sky or the switch is not sound. */
export function nightPlan(night = NIGHT) {
  if (!night || typeof night !== 'object') return null;
  const { base, bridge, styles = [], modules = [], pictures = [] } = night;
  if (typeof base !== 'string' || !FOLDER.test(base)) return null;
  if (!named([bridge], '.mjs') || !named(styles, '.css') || !named(modules, '.mjs') || !named(pictures, '.webp'))
    return null;
  const at = (name) => base + name;
  return {
    bridge: at(bridge),
    styles: styles.map(at),
    modules: modules.map(at),
    pictures: pictures.map(at),
  };
}

/** Lay the new sky's style sheets, its pictures' early fetch and its helper modules into the page, once. */
export function layNight(doc, plan) {
  const root = doc.documentElement;
  if (root.hasAttribute('data-night-door')) return false;
  root.setAttribute('data-night-door', '');
  const add = (tag, set) => doc.head.append(Object.assign(doc.createElement(tag), set));
  for (const href of plan.styles) add('link', { rel: 'stylesheet', href });
  for (const href of plan.pictures) add('link', { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href });
  for (const src of plan.modules) add('script', { type: 'module', src });
  return true;
}
