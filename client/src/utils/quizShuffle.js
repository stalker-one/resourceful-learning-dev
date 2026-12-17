/**
 * Fisher–Yates shuffle — fair random order (unlike Array.sort(() => Math.random() - 0.5)).
 * Returns a new array of indices [0..length-1] in random order.
 */
export function shuffledIndices(length) {
  const n = Math.max(0, Number(length) || 0);
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Apply index order to a list of choice strings. */
export function reorderChoices(choices, order) {
  return order.map((i) => choices[i]);
}
