// Types for tools/e2e-chrome.mjs (the browser resolver of the e2e scripts).
export const SHARED_CACHE: string;
export type ChromeKind = "headless-shell" | "chrome";
export function browserCaches(env?: Record<string, string | undefined>): string[];
export function findChrome(opts?: { kind?: ChromeKind; caches?: string[] }): string | undefined;
export function resolveChrome(opts?: { kind?: ChromeKind; env?: Record<string, string | undefined>; caches?: string[] }): string;
