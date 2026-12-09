// tope-ip (O4a): a cap on how many connections one network address may hold open at once. One machine opening thousands of
// sockets is the cheapest way to fill a world (its aforo) or to starve the tick; the cap makes a single address cost a few
// slots, not all of them. Pure: no sockets, no clock. server.ts asks `entrar` when a connection arrives and `salir` when it closes.
//   · MOTOR_MAX_CONN_IP=<n>   connections per address (default CONEXIONES_POR_IP_DEFECTO); 0 = no cap. Published in limits.json.
//   · MOTOR_PROXY_CONFIABLE=si  every connection comes through the operator's reverse proxy, so the address is the LAST entry of
//     X-Forwarded-For (the one the proxy itself wrote). Without it, that header is only believed when the socket itself is local
//     (a proxy on the same machine, as in the fleet's Caddy) — a header from anywhere else would let a client choose its own address.
// A local socket with no forwarded address (development, the load test, QA, bots on this machine, the MCP bridge) is never capped.
// An IPv6 address counts by its /64 (one home or one server gets a whole /64, so counting full addresses would be no cap at all).
import { esLoopback } from "./enlace-espejo.ts";

/** Connections one address may hold at once when nothing is configured: a whole classroom, café or VR meetup behind one NAT fits. */
export const CONEXIONES_POR_IP_DEFECTO = 20;
/** The biggest value accepted (anything above is «no cap» in practice and almost certainly a typo). */
export const CONEXIONES_POR_IP_MAX = 10_000;

export type TopeIpConfig = { ok: true; max: number } | { ok: false; error: string };

/** Read MOTOR_MAX_CONN_IP: unset or empty = the default; a whole number 0..10000 (0 = no cap). Anything else is refused with what to write. */
export function leerTopeIp(v: string | undefined): TopeIpConfig {
  if (v === undefined || v.trim() === "") return { ok: true, max: CONEXIONES_POR_IP_DEFECTO };
  const t = v.trim();
  if (!/^\d+$/.test(t) || Number(t) > CONEXIONES_POR_IP_MAX) {
    return { ok: false, error: `MOTOR_MAX_CONN_IP=${t.slice(0, 20)} is not a whole number from 0 to ${CONEXIONES_POR_IP_MAX}: write the most connections one address may hold (default ${CONEXIONES_POR_IP_DEFECTO}; 0 = no cap)` };
  }
  return { ok: true, max: Number(t) };
}

/** The text of the close reason (a close reason holds 123 bytes): says the cap and how to fix it, for people and for agents. */
export function motivoTopeIp(max: number): string {
  return `too many connections from your address (max ${max}): close other tabs or devices, or raise MOTOR_MAX_CONN_IP`;
}

/** An address as the cap counts it: IPv4-mapped IPv6 as IPv4, other IPv6 by its first 64 bits, lowercase. Null when it is not an address. */
export function claveIp(ip: string | undefined): string | null {
  if (!ip) return null;
  let x = ip.trim().toLowerCase().replace(/%.*$/, ""); // drop a zone id (fe80::1%eth0)
  if (x.startsWith("[") && x.endsWith("]")) x = x.slice(1, -1);
  const m = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(x);
  if (m) x = m[1]!;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(x)) return x.split(".").every((p) => Number(p) <= 255) ? x : null;
  if (!x.includes(":") || !/^[0-9a-f:.]+$/.test(x) || x.includes(":::")) return null;
  const [cabeza, cola, ...resto] = x.split("::");
  if (resto.length) return null;
  const izq = cabeza ? cabeza.split(":") : [], der = cola ? cola.split(":") : [];
  if (cola === undefined ? izq.length !== 8 : izq.length + der.length > 7) return null;
  const grupos = [...izq, ...Array(8 - izq.length - der.length).fill("0"), ...der];
  if (grupos.length !== 8 || !grupos.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** Which address a connection counts under, or null = not capped (a local socket with no forwarded address, or one that is not an address). */
export function ipDeConexion(remota: string | undefined, forwardedFor: string | string[] | undefined, proxyConfiable: boolean): string | null {
  const cabecera = Array.isArray(forwardedFor) ? forwardedFor.join(",") : forwardedFor;
  const ultimo = cabecera?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  if (ultimo && (proxyConfiable || esLoopback(remota))) {
    const c = claveIp(ultimo);
    if (c) return esLoopback(ultimo) ? null : c;
  }
  if (esLoopback(remota)) return null;
  return claveIp(remota);
}

export type TopeIp = {
  /** The cap, 0 = none. */
  readonly max: number;
  /** A connection from `clave` arrives: true = counted, go ahead; false = over the cap, refuse it (nothing is counted). A null key is never capped. */
  entrar: (clave: string | null) => boolean;
  /** A counted connection from `clave` closed. Safe to call for a key that was never counted. */
  salir: (clave: string | null) => void;
  /** How many connections `clave` holds now. */
  cuenta: (clave: string) => number;
  /** How many different addresses hold at least one. */
  direcciones: () => number;
};

export function crearTopeIp(max: number): TopeIp {
  const tope = Number.isFinite(max) && max > 0 ? Math.floor(max) : 0;
  const por = new Map<string, number>();
  return {
    max: tope,
    entrar: (clave) => {
      if (tope === 0 || clave === null) return true;
      const n = por.get(clave) ?? 0;
      if (n >= tope) return false;
      por.set(clave, n + 1);
      return true;
    },
    salir: (clave) => {
      if (tope === 0 || clave === null) return;
      const n = por.get(clave);
      if (n === undefined) return;
      if (n <= 1) por.delete(clave); else por.set(clave, n - 1);
    },
    cuenta: (clave) => por.get(clave) ?? 0,
    direcciones: () => por.size,
  };
}
