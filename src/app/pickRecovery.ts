/** Replace just the armed input. Picking an input already in another row keeps the pick armed. */
export function replacePickedInput<T>(
  items: readonly T[], armed: string, replacement: T, key: (item: T) => string,
): T[] | null {
  const index = items.findIndex(item => key(item) === armed);
  if (index < 0 || items.some((item, i) => i !== index && key(item) === key(replacement))) return null;
  const next = [...items];
  next[index] = replacement;
  return next;
}
