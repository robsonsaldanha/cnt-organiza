import { v7 } from "uuid";

/** UUID v7 (ordenável pelo tempo). */
export function novoId(): string {
  return v7();
}
