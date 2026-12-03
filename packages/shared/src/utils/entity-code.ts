import type { CounterEntityType } from "../enums.js";

/**
 * Formats an atomic counter value into a canonical SpecTrace entity code.
 * Example: formatEntityCode("SPC", "REQ", 1) -> "SPC-REQ-001"
 */
export function formatEntityCode(
  projectKey: string,
  entityType: CounterEntityType,
  value: number,
): string {
  const padded = String(value).padStart(3, "0");
  return `${projectKey.toUpperCase()}-${entityType}-${padded}`;
}
