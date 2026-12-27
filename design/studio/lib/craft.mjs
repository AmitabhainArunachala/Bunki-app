// The one craft rule a plan is held to. There were twenty more. The owner saw the pages they made and preferred the ones made before them.
export function checkCraft(card) {
  if (card.tier !== 'picture' || card.state === 'planned') return [];
  const works = new Set(card.works ?? []);
  return works.size >= 2 ? [] : [`The page stands on ${works.size} works. Look for one or two more, so the lower half is as strong as the opening.`];
}
