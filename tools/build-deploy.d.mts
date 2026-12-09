// Types for tools/build-deploy.mjs.
export const NODE: { version: string; sha256: { x64: string; arm64: string } };
export function serverPackages(): string[];
export function fillTemplate(template: string, datos: { build: string; payloadB64: string }): string;
export const OPTIMIZAR_DEPS: string[];
