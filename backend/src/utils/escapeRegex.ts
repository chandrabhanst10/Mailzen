/** Escapes every RegExp metacharacter so user input matches literally. */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
}
