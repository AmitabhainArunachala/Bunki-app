// Start with what the street shows. A learner can follow the local word
// into its real Kyoto entry without changing location or recording a grade.
// Use whole senses in the bundled lexicon, never a substring of e.g. "high
// school" or "blood circulation". An itinerary may legitimately lack a word.
const topics = {
  street: ['shopping', 'shop', 'retail', 'market', 'store', 'merchant', 'goods', 'to sell', 'to buy'],
  lane: ['lantern', 'light', 'lamp', 'twilight', 'evening', 'night', 'light bulb', 'dark', 'to shine'],
  crossing: ['intersection', 'crossing', 'crossroads', 'traffic', 'road', 'street', 'bridge', 'highway', 'cross'],
  shrine: ['shinto shrine', 'shrine', 'temple', 'temple bell', 'prayer', 'to pray', 'festival', 'worship', 'god', 'gate'],
  rooftops: ['rooftop', 'roof', 'roof tile', 'view', 'scenery', 'horizon', 'landscape', 'stairs', 'window'],
  sky: ['sky', 'stars', 'star', 'planet', 'moon', 'sunset', 'sunrise', 'universe', 'cloud', 'weather', 'satellite'],
};

export function streetWords(rows) {
  const routes = new Map();
  const surfaces = new Map();
  for (const row of rows) {
    const name = row[0] + '/' + row[1];
    surfaces.set(name, (surfaces.get(name) || 0) + 1);
  }
  for (const row of rows) {
    const [word, reading, gloss, band] = row;
    if (!(band >= 1 && band <= 5) || !reading || !gloss ||
        !/^[\p{Script=Han}々ぁ-ゖァ-ヶー]{1,5}$/u.test(word) ||
        surfaces.get(word + '/' + reading) !== 1) continue;
    const senses = gloss.toLowerCase().split(/[,;]/u).map(s => s.trim());
    for (const [spot, terms] of Object.entries(topics)) {
      const rank = terms.findIndex(term => senses.includes(term));
      if (rank < 0) continue;
      const key = spot + '/N' + band;
      const before = routes.get(key);
      if (!before || before.rank > rank) routes.set(key, { row, rank });
    }
  }
  return new Map(Array.from(routes, ([key, value]) => [key, value.row]));
}

export function streetDiscovery(instance, rows, control, language, active) {
  const nav = instance.wrap?.querySelector('#city-nav-dock');
  if (!nav || !rows?.length || typeof instance.openWord !== 'function') return null;
  const button = nav.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = 'city-nav-btn bunki-level-word';
  button.hidden = true;
  // The narrow street keeps the graded encounter above the walk controls.
  // Older streets keep both the destinations and the word inside the dock.
  const places = instance.wrap.querySelector('#city-places') || nav;
  const wordSlot = instance.wrap.querySelector('#city-word') || nav;
  wordSlot.prepend(button);
  let routes, current, pressed, location, disposed = false;
  function update() {
    if (disposed) return;
    const { level } = control.state;
    const place = places.querySelector('[data-spot].is-active')?.dataset.spot || 'street';
    if (level && !routes) routes = streetWords(rows);
    const next = level && routes.get(place + '/' + level);
    if (control.state.preview || place !== location || next !== current) pressed = null;
    current = next;
    location = place;
    button.hidden = !current;
    if (!current) return;
    const [word, reading] = current;
    const title = level + '　' + word;
    button.lang = 'ja';
    if (button.textContent !== title) button.textContent = title;
    button.setAttribute('aria-label', language() === 'ja'
      ? title + '（' + reading + '）を開く'
      : 'Open ' + level + ' · ' + word + ' · ' + reading);
  }
  button.addEventListener('pointerdown', () => {
    update();
    pressed = !control.state.preview && current;
  });
  button.addEventListener('pointercancel', () => { pressed = null; });
  button.addEventListener('click', event => {
    event.stopPropagation();
    update(); // A class mutation may still be waiting for its observer.
    const row = event.detail || event.pointerType ? pressed : current;
    pressed = null;
    if (!row || disposed || !active() || control.state.preview || row !== current ||
        button.hidden || places.hidden === false && places !== nav || nav.classList.contains('is-hidden')) return;
    instance.openWord(row[0], row[1]);
  });
  const observer = new MutationObserver(update);
  for (const spot of places.querySelectorAll('[data-spot]'))
    observer.observe(spot, { attributes: true, attributeFilter: ['class'] });
  update();
  return { update, destroy() { disposed = true; observer.disconnect(); } };
}
