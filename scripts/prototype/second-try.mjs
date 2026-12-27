/** The one fault of the test browser itself that gets a second try. On GitHub's machines Safari's engine now and then
 * gives up on opening a page and says only this; it hit four runs at four different places.
 * The page is then opened once more in a fresh browser, and the check says so. A second time is red, and nothing
 * else gets a second try: a page that is slow, missing or broken stays red the first time. */
export const GAVE_UP = 'page.goto: WebKit encountered an internal error';

/** `error` is that fault, or was thrown because of it. */
export function gaveUp(error) {
  const says = (error?.cause ?? error)?.message ?? '';
  return String(says).split('\n')[0].trim() === GAVE_UP;
}

/** Runs `look`. When the browser gave up, `note` writes it down, `fresh` starts a new one, and `look` runs a last time. */
export async function lookAgain(look, fresh, note) {
  try {
    return await look();
  } catch (error) {
    if (!gaveUp(error)) throw error;
    note();
    await fresh();
    return look();
  }
}

/** The line for the summary, or nothing. */
export const saidAgain = (places) =>
  places.length
    ? `Opened once more in a fresh browser, because the test browser itself gave up ("${GAVE_UP}"): ${places.join(', ')}.`
    : '';
