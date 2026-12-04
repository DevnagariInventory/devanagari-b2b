import { fyStart, today } from "./date";
import { isValidDate } from "./validation-ops";

/** The period asked for in the address bar; falls back to this financial year up to today. */
export function statementRange(from?: string | null, to?: string | null) {
  const a = from && isValidDate(from) && from >= "2000-01-01" ? from : fyStart();
  const b = to && isValidDate(to) && to <= "2100-12-31" ? to : today();
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}
