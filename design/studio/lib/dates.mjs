// Museums often fill the date with the painter's life or the whole period. Printed after a name, that reads as the year of the work.
const PERIODS = { '1392-1573': 'Muromachi period', '1573-1615': 'Momoyama period', '1615-1868': 'Edo period', '1868-1912': 'Meiji period' };

export function whenMade(date, lived) {
  const plain = String(date).replace(/\s*[–—-]\s*/gu, '-');
  const life = String(lived ?? '').match(/\d{4}\s*[–—-]\s*\d{4}/u)?.[0].replace(/\s*[–—-]\s*/u, '-');
  if (life && plain === life) return 'undated';
  return PERIODS[plain] ?? date;
}
