/** Escapes user text so it can never act as a regular expression or inject a query. */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
