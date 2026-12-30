/** What each level looks like: its file number, its place in school, its print. The colours stand in kanji.css. */
const met = (n, no) => ({ holder: 'The Metropolitan Museum of Art', number: no, url: `https://www.metmuseum.org/art/collection/search/${n}` });
const cma = (n) => ({ holder: 'The Cleveland Museum of Art', number: n, url: `https://www.clevelandart.org/art/${n}` });
const work = (maker, title, date, museum, alt, at = '50% 50%') => ({ maker, title, date, ...museum, alt, at });

export const DAWN = work('Utagawa Kunisada', 'Futami-ga-ura Rocks at Ise, Land of Dawn', 'ca. 1835', met(44979, 'JP1497'), 'The sun rises behind the two roped rocks at Futami and throws long rays over the sea', '30% 40%');

export const LOOKS = Object.freeze({
  '10級': { key: '10', school: 'First year of school', print: work('Katsushika Hokusai', 'Mitsui Shop at Surugachō in Edo', 'ca. 1830–32', met(55238, 'JP1296'), 'Two kites over the roofs of Edo, roofers at work, Mount Fuji between the houses', '50% 55%') },
  '9級': { key: '09', school: 'Second year', print: work('Utagawa Hiroshige', 'Suruga Street', 'ca. 1836', met(37052, 'JP601'), 'A busy street of cloth shops with Mount Fuji at its end', '50% 60%') },
  '8級': { key: '08', school: 'Third year', print: work('Katsushika Hokusai', 'Ejiri in Suruga Province', 'ca. 1830–32', met(36493, 'JP12'), 'A gust of wind takes hats and papers away over the rice fields', '60% 60%') },
  '7級': { key: '07', school: 'Fourth year', print: work('Utagawa Hiroshige', 'Fukuroi', 'ca. 1840', met(37222, 'JP778'), 'Great kites pull at their lines high over the fields', '20% 30%') },
  '6級': { key: '06', school: 'Fifth year', print: work('Katsushika Hokusai', 'In the Mountains of Tōtomi Province', 'ca. 1830–32', met(36505, 'JP24'), 'Sawyers work on a huge beam that leans across Mount Fuji', '50% 45%') },
  '5級': { key: '05', school: 'Sixth year', print: work('Utagawa Kunisada', 'Abalone Divers off the Coast of Ise', 'early 1830s', cma('1916.944'), 'Divers and their boats in a quiet bay', '40% 45%') },
  '4級': { key: '04', school: 'Middle school', print: work('Utagawa Kuniyoshi', 'Calming the Stormy Sea at Tsunoda', '1835–36', met(45287, 'JP2860'), 'A monk stands in the bow of a boat among towering blue waves', '70% 50%') },
  '3級': { key: '03', school: 'End of middle school', print: work('Utagawa Hiroshige', 'Evening Glow, Tsushima Province', 'ca. 1853', met(53785, 'JP2508'), 'A rainbow over the islands as the evening clears', '50% 62%') },
  '準2級': { key: '02p', school: 'High school', print: work('Utagawa Hiroshige', 'Evening Glow at Seta', '1857', cma('1985.316'), 'Red evening light over a long bridge, a wooded island and white sails', '50% 45%') },
  '2級': { key: '02', school: 'End of high school', print: work('Utagawa Hiroshige', 'Fireworks at Ryōgoku', '1858', cma('1940.986'), 'A rocket climbs over the dark river and bursts into stars', '50% 20%') },
  '準1級': { key: '01p', school: 'University', print: work('Utagawa Hiroshige', 'Evening Snow at Kambara', '1833', cma('1985.317'), 'Three people walk through deep snow at night', '60% 70%') },
  '1級': { key: '01', school: 'The far end', print: work('Yashima Gakutei', 'Red Carp Ascending a Waterfall', 'late 1820s', met(54158, 'JP2374'), 'A red carp drives itself straight up a waterfall', '60% 3%') },
});
export const artOf = (key) => new URL(`./art/${key}.webp`, import.meta.url).href;
