/** Format a date in the user's local time zone as DD.MM.YY. */
export function formatDisplayDate(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}.${month}.${String(date.getFullYear()).slice(-2)}`;
}
