// Kyoto rendering tier selection over injected facts only. No ambient access.
const INPUT_KEYS = Object.freeze(['want','contextLost','webgl2','mobileCeiling','sessionCap',
  'finePointerAndHover','touch','phone','iosLike','iosShell','reducedMotion','dpr']);
const WANTS = ['still','auto','full','light'];
const GL_STATES = ['untried','ok','software','refused'];
const CEILINGS = ['light','still'];
const SESSION_CAPS = ['none','still','light'];
const BOOLEAN_KEYS = ['contextLost','finePointerAndHover','touch','phone','iosLike','iosShell','reducedMotion'];
const FINE_QUERY = '(pointer: fine) and (hover: hover)';
const COARSE_QUERY = '(any-pointer: coarse)';
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render driver/iu;
const ATTRS = { failIfMajorPerformanceCaveat: true, powerPreference: 'low-power', antialias: false,
  stencil: false, alpha: false, preserveDrawingBuffer: false };

export const KYOTO_MAX_DPR = Object.freeze({ light: 1.5, full: 2 });
export const KYOTO_CONTEXT_ATTRIBUTES = Object.freeze({
  full: Object.freeze({ ...ATTRS }), light: Object.freeze({ ...ATTRS }),
});

export function clampKyotoDpr(tier, dpr) {
  if (tier !== 'full' && tier !== 'light') throw new RangeError('invalid tier');
  if (typeof dpr !== 'number' || !Number.isFinite(dpr) || dpr <= 0) throw new RangeError('invalid DPR');
  return Math.min(KYOTO_MAX_DPR[tier], dpr);
}

function readTierInput(input) {
  if (Object.getPrototypeOf(input) !== Object.prototype) return null;
  const names = Object.getOwnPropertyNames(input);
  if (names.length !== INPUT_KEYS.length || Object.getOwnPropertySymbols(input).length !== 0) return null;
  for (const name of names) if (!INPUT_KEYS.includes(name)) return null;
  const descriptors = Object.getOwnPropertyDescriptors(input);
  const values = {};
  for (const key of INPUT_KEYS) {
    const descriptor = descriptors[key];
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) return null;
    values[key] = descriptor.value;
  }
  return values;
}

function validateTierInput(input) {
  const x = readTierInput(input);
  if (!x || !WANTS.includes(x.want) || !GL_STATES.includes(x.webgl2) ||
      !CEILINGS.includes(x.mobileCeiling) || !SESSION_CAPS.includes(x.sessionCap)) return null;
  if (BOOLEAN_KEYS.some(key => typeof x[key] !== 'boolean')) return null;
  if (typeof x.dpr !== 'number' || !Number.isFinite(x.dpr) || x.dpr <= 0) return null;
  return x;
}

function safeValidate(input) {
  try { return validateTierInput(input); } catch { return null; }
}
function isDesktop(x) {
  return x.finePointerAndHover && !x.phone && !x.iosLike && !x.iosShell;
}

export function decideKyotoTier(input) {
  const x = safeValidate(input);
  if (!x) return { tier: 'still', reason: 'invalid-input' };
  if (x.contextLost) return { tier: 'still', reason: 'context-lost' };
  if (x.reducedMotion) return { tier: 'still', reason: 'reduced-motion' };
  if (x.webgl2 === 'refused') return { tier: 'still', reason: 'no-webgl2' };
  if (x.webgl2 === 'software') return { tier: 'still', reason: 'software-drawing' };
  if (x.sessionCap === 'still') return { tier: 'still', reason: 'session-still' };
  if (x.want === 'still') return { tier: 'still', reason: 'asked-still' };
  const limited = !isDesktop(x) || x.touch;
  if (limited && x.want === 'auto' && x.mobileCeiling === 'still') return { tier: 'still', reason: 'mobile-gate' };
  if (limited) return { tier: 'light', reason: 'mobile-light' };
  if (x.sessionCap === 'light') return { tier: 'light', reason: 'session-light' };
  if (x.want === 'light') return { tier: 'light', reason: 'asked-light' };
  return { tier: 'full', reason: 'desktop-full' };
}

export function defaultDevice(input) {
  const x = safeValidate(input);
  return x && isDesktop(x) ? 'desktop' : 'mobile';
}
export function defaultSkyChoice(device) {
  return device === 'desktop' ? 'classic' : 'still';
}
function readField(object, key) {
  try { return object === null || object === undefined ? undefined : object[key]; } catch { return undefined; }
}
function safeMatch(browser, query, fallback) {
  try {
    const queryMedia = readField(browser, 'matchMedia');
    if (typeof queryMedia !== 'function') return fallback;
    const result = queryMedia.call(browser, query);
    if (result === null || result === undefined) return fallback;
    const matches = result.matches;
    return typeof matches === 'boolean' ? matches : fallback;
  } catch { return fallback; }
}
function readDpr(browser) {
  try { const value = browser.devicePixelRatio; return value === undefined ? 1 : value; } catch { return 1; }
}
function readIosShell(browser) {
  try { return Boolean(browser.kairoIOSHost); } catch { return false; }
}
function hasMobileHint(deviceInfo) {
  try {
    const data = deviceInfo && deviceInfo.userAgentData;
    return Boolean(data && typeof data === 'object' && data.mobile === true);
  } catch { return false; }
}

export function browserTierInput(browser, request) {
  const deviceInfo = readField(browser, 'navigator');
  const userAgent = readField(deviceInfo, 'userAgent');
  const platform = readField(deviceInfo, 'platform');
  const ua = typeof userAgent === 'string' ? userAgent : '';
  const plat = typeof platform === 'string' ? platform : '';
  const maxTouch = readField(deviceInfo, 'maxTouchPoints');
  const touchPoints = typeof maxTouch === 'number' && Number.isFinite(maxTouch) && maxTouch > 0 ? maxTouch : 0;
  const iosHandheld = /iphone|ipad|ipod/i.test(ua) || /iphone|ipad|ipod/i.test(plat);
  const macLike = /macintosh|macintel|mac os x|macos/i.test(ua) || /macintosh|macintel|mac os x|macos/i.test(plat);
  const iosLike = iosHandheld || (macLike && touchPoints > 1);
  const mobileToken = /android|mobile|mobi|tablet|ipad|playbook|silk|kindle|iemobile|blackberry|webos|opera mini|windows phone|fennec|symbian|maemo|bb10|phone/i.test(ua) ||
    /android|mobile|tablet|playbook/i.test(plat);
  const desktopHint = /windows nt|win32|win64|linux x86_64|linux i686|linux arm|x11|cros|desktop/i.test(ua) ||
    /win32|win64|linux x86_64|linux i686|linux arm|x11|cros/i.test(plat) || (macLike && touchPoints <= 1);
  const finePointerAndHover = safeMatch(browser, FINE_QUERY, false);
  const coarsePointer = safeMatch(browser, COARSE_QUERY, false);
  const reducedMotion = safeMatch(browser, MOTION_QUERY, true);
  const phone = iosLike || mobileToken || hasMobileHint(deviceInfo) || !desktopHint;
  return {
    want: request.want, contextLost: request.contextLost, webgl2: request.webgl2,
    mobileCeiling: request.mobileCeiling, sessionCap: request.sessionCap,
    finePointerAndHover, touch: coarsePointer || touchPoints > 0, phone, iosLike,
    iosShell: readIosShell(browser), reducedMotion, dpr: readDpr(browser),
  };
}

function readRenderer(gl, id) {
  try {
    if (id === undefined || id === null) return null;
    const name = gl.getParameter(id);
    return typeof name === 'string' ? name : null;
  } catch { return null; }
}

function readUnmaskedRenderer(gl) {
  try {
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return extension ? readRenderer(gl, extension.UNMASKED_RENDERER_WEBGL) : null;
  } catch { return null; }
}
function readOrdinaryRenderer(gl) {
  try { return readRenderer(gl, gl.RENDERER); } catch { return null; }
}

function rendererLabel(name) {
  return typeof name === 'string' && name.length > 0 ? name : 'withheld';
}

function reportRenderers(unmasked, ordinary) {
  try {
    console.debug(`[kyoto-tier] unmasked=${rendererLabel(unmasked)} renderer=${rendererLabel(ordinary)}`);
  } catch { /* diagnostics only */ }
}

export function classifyKyotoContext(gl) {
  if (gl === null || gl === undefined) return 'refused';
  const unmasked = readUnmaskedRenderer(gl);
  const ordinary = readOrdinaryRenderer(gl);
  reportRenderers(unmasked, ordinary);
  return [unmasked, ordinary].some(name => typeof name === 'string' && SOFTWARE.test(name)) ? 'software' : 'ok';
}
