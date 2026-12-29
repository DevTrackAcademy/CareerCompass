/** The first letters of the first and last name, for the round badge. */
export function initialsOf(name) {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)].map((word) => [...word][0]) : [...words[0]].slice(0, 2);
  return letters.join('').toUpperCase();
}

export const firstNameOf = (name) => name.trim().split(/\s+/)[0];
