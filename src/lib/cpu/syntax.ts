import { OP_NAMES, REGISTER_NAMES, type RegisterName } from "./types";
import { MAX_BYTE } from "./state";

export function includes<T extends string>(items: readonly T[], name: string): name is T {
  return (items as readonly string[]).includes(name);
}

export function isRegisterName(name: string): name is RegisterName {
  return includes(REGISTER_NAMES, name);
}

export function isReserved(name: string): boolean {
  const upper = name.toUpperCase();
  return upper === "SP" || isRegisterName(upper) || includes(OP_NAMES, upper);
}

export const LABEL_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function isByte(text: string): boolean {
  return /^\d+$/.test(text) && Number(text) <= MAX_BYTE;
}
