/**
 * The browser inserts a dropped word exactly at the caret, which often glues
 * it to its neighbours ("endTypeScriptto"). Add spaces where needed.
 */
export function padInsertedWord(before: string, after: string, term: string): string {
  let i = 0;
  while (i < before.length && before[i] === after[i]) i++;
  if (after.slice(i, i + term.length) !== term) {
    // Common prefix may end inside the term; search nearby instead.
    const j = after.indexOf(term, Math.max(0, i - term.length));
    if (j < 0) return after;
    i = j;
  }
  const left = after.slice(0, i);
  const right = after.slice(i + term.length);
  const padL = left && !/\s$/.test(left) ? " " : "";
  const padR = right && !/^[\s.,;:!?)]/.test(right) ? " " : "";
  return `${left}${padL}${term}${padR}${right}`;
}
