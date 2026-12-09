// O4a: the per-address connection cap. Pure pieces (config, address key, counter) and the real door: a socket that comes through
// a local proxy (X-Forwarded-For) is counted under the address it names; past the cap it is closed with CIERRE_TOPE_IP and a reason that says the fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WebSocket } from "ws";
import { CIERRE_TOPE_IP, startServer } from "../packages/server/src/server.ts";
import { CIERRE_TOPE_IP as CODIGO_NET } from "../packages/net/src/index.ts";
import {
  claveIp, CONEXIONES_POR_IP_DEFECTO, CONEXIONES_POR_IP_MAX, crearTopeIp, ipDeConexion, leerTopeIp, motivoTopeIp,
} from "../packages/server/src/tope-ip.ts";

const MOTOR = { build: "dev", commit: "0".repeat(40), imagen: "" };
const abierto = (ws: WebSocket) => new Promise<void>((ok, ko) => { ws.once("open", () => ok()); ws.once("error", ko); });
const cerrado = (ws: WebSocket) => new Promise<{ code: number; reason: string }>((ok) => ws.once("close", (code, reason) => ok({ code, reason: reason.toString() })));
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("leerTopeIp: unset is the default, 0 is no cap, a bad value is refused with what to write", () => {
  assert.deepEqual(leerTopeIp(undefined), { ok: true, max: CONEXIONES_POR_IP_DEFECTO });
  assert.deepEqual(leerTopeIp(""), { ok: true, max: CONEXIONES_POR_IP_DEFECTO });
  assert.deepEqual(leerTopeIp(" 5 "), { ok: true, max: 5 });
  assert.deepEqual(leerTopeIp("0"), { ok: true, max: 0 });
  assert.deepEqual(leerTopeIp(String(CONEXIONES_POR_IP_MAX)), { ok: true, max: CONEXIONES_POR_IP_MAX });
  for (const mal of ["abc", "-1", "1.5", "20 conexiones", String(CONEXIONES_POR_IP_MAX + 1)]) {
    const r = leerTopeIp(mal);
    assert.equal(r.ok, false, mal);
    if (!r.ok) assert.match(r.error, /MOTOR_MAX_CONN_IP.*whole number from 0 to 10000.*default 20.*0 = no cap/);
  }
});

test("motivoTopeIp: says the cap and the fix, and fits a close reason (123 bytes)", () => {
  const m = motivoTopeIp(20);
  assert.match(m, /max 20/); assert.match(m, /MOTOR_MAX_CONN_IP/); assert.match(m, /close other/);
  assert.ok(Buffer.byteLength(motivoTopeIp(CONEXIONES_POR_IP_MAX)) <= 123);
});

test("claveIp: IPv4-mapped is IPv4, IPv6 counts by its /64, junk is not an address", () => {
  assert.equal(claveIp("203.0.113.9"), "203.0.113.9");
  assert.equal(claveIp("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(claveIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64");
  assert.equal(claveIp("2001:DB8:1:2::7"), "2001:db8:1:2::/64", "same /64, any case, any spelling");
  assert.equal(claveIp("2001:db8:1:2:0:0:0:1"), claveIp("2001:db8:1:2::9"));
  assert.notEqual(claveIp("2001:db8:1:3::1"), claveIp("2001:db8:1:2::1"));
  assert.equal(claveIp("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(claveIp("[2001:db8::1]"), "2001:db8:0:0::/64");
  for (const mal of [undefined, "", "hello", "999.1.1.1", "1:2:3", "1::2::3", "gggg::1", "1.2.3"]) assert.equal(claveIp(mal as string), null, String(mal));
});

test("ipDeConexion: local sockets are not capped; a forwarded address is believed only from a local socket or a trusted proxy", () => {
  assert.equal(ipDeConexion("127.0.0.1", undefined, false), null, "development, the load test, QA, bots on this machine");
  assert.equal(ipDeConexion("::1", undefined, false), null);
  assert.equal(ipDeConexion("::ffff:127.0.0.1", undefined, false), null);
  assert.equal(ipDeConexion("203.0.113.9", undefined, false), "203.0.113.9");
  assert.equal(ipDeConexion("127.0.0.1", "198.51.100.4", false), "198.51.100.4", "a proxy on this machine: the address it wrote");
  assert.equal(ipDeConexion("127.0.0.1", "6.6.6.6, 198.51.100.4", false), "198.51.100.4", "the LAST entry is the proxy's own; the first is whatever the client claimed");
  assert.equal(ipDeConexion("127.0.0.1", ["6.6.6.6", "198.51.100.4"], false), "198.51.100.4", "the header repeated");
  assert.equal(ipDeConexion("203.0.113.9", "198.51.100.4", false), "203.0.113.9", "from outside nobody chooses their own address");
  assert.equal(ipDeConexion("172.18.0.1", "198.51.100.4", true), "198.51.100.4", "an operator's proxy in front, not on this machine");
  assert.equal(ipDeConexion("127.0.0.1", "garbage", false), null, "a header that is not an address falls back to the socket (local = not capped)");
  assert.equal(ipDeConexion("203.0.113.9", "garbage", true), "203.0.113.9");
  assert.equal(ipDeConexion(undefined, undefined, false), null);
});

test("crearTopeIp: the cap lets n through, frees a slot on salir, never goes negative, 0 = none, null = never capped", () => {
  const t = crearTopeIp(2);
  assert.equal(t.entrar("a"), true); assert.equal(t.entrar("a"), true); assert.equal(t.entrar("a"), false);
  assert.equal(t.cuenta("a"), 2, "a refused one is not counted");
  assert.equal(t.entrar("b"), true, "another address has its own slots");
  t.salir("a"); assert.equal(t.entrar("a"), true); assert.equal(t.entrar("a"), false);
  t.salir("a"); t.salir("a"); t.salir("a"); t.salir("never-seen");
  assert.equal(t.cuenta("a"), 0); assert.equal(t.direcciones(), 1, "an address with no connection leaves no trace");
  assert.equal(t.entrar(null), true); t.salir(null);
  const sin = crearTopeIp(0);
  for (let i = 0; i < 1000; i++) assert.equal(sin.entrar("a"), true);
  assert.equal(sin.direcciones(), 0, "no cap = nothing is counted, no memory");
  for (const raro of [NaN, -3]) assert.equal(crearTopeIp(raro).max, 0);
});

test("the door: past the cap an address is closed with CIERRE_TOPE_IP and the fix; others get in; a slot is freed on close", async () => {
  assert.equal(CIERRE_TOPE_IP, 4006); assert.equal(CODIGO_NET, 4006);
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: MOTOR, maxConexionesIp: 2 });
  const abiertos: WebSocket[] = [];
  const desde = (ip?: string) => new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { headers: ip ? { "x-forwarded-for": ip } : {} });
  try {
    for (let i = 0; i < 2; i++) { const ws = desde("198.51.100.4"); abiertos.push(ws); await abierto(ws); }
    await pausa(50);
    const tercero = desde("198.51.100.4");
    const c = await cerrado(tercero);
    assert.equal(c.code, CIERRE_TOPE_IP); assert.equal(c.reason, motivoTopeIp(2));
    const otro = desde("198.51.100.5"); abiertos.push(otro); await abierto(otro);
    const local = desde(); abiertos.push(local); await abierto(local); // no forwarded address on a local socket: never capped
    const local2 = desde(); abiertos.push(local2); await abierto(local2);
    const local3 = desde(); abiertos.push(local3); await abierto(local3);
    await pausa(50);
    const m = await (await fetch(`http://127.0.0.1:${srv.port}/metrics`)).json();
    assert.equal(m.conexiones.rechazadasIp, 1); assert.equal(m.conexiones.rechazadasLlenas, 0); assert.equal(m.conexiones.aceptadas, 6);
    assert.equal(srv.metrics().conectados, 6, "the refused one never became a player");
    const prom = await (await fetch(`http://127.0.0.1:${srv.port}/metrics.prom`)).text();
    assert.match(prom, /numinia_connections_total\{result="rejected_ip"\} 1/);
    abiertos[0]!.close(); await cerrado(abiertos[0]!); await pausa(50);
    const cuarto = desde("198.51.100.4"); abiertos.push(cuarto); await abierto(cuarto);
    await pausa(50);
    assert.equal(srv.metrics().conectados, 6, "one left, one came in");
  } finally { for (const ws of abiertos) ws.close(); await srv.close(); }
});

test("the door with no cap (0): the same address may hold as many as it likes", async () => {
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: MOTOR, maxConexionesIp: 0 });
  const abiertos: WebSocket[] = [];
  try {
    for (let i = 0; i < 5; i++) { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { headers: { "x-forwarded-for": "198.51.100.4" } }); abiertos.push(ws); await abierto(ws); }
    await pausa(50);
    assert.equal(srv.metrics().conectados, 5);
  } finally { for (const ws of abiertos) ws.close(); await srv.close(); }
});

test("the default is published: limits.json says CONEXIONES_POR_IP_DEFECTO, the variable and the sheet that keeps it", () => {
  const lim = (JSON.parse(readFileSync("limits.json", "utf8")).limits as { key: string; value: number; state: string; source: string }[]).find((e) => e.key === "connections_per_ip");
  assert.ok(lim, "limits.json has connections_per_ip");
  assert.equal(lim.value, CONEXIONES_POR_IP_DEFECTO);
  assert.equal(lim.state, "config");
  assert.match(lim.source, /packages\/server\/src\/tope-ip\.ts/); assert.match(lim.source, /MOTOR_MAX_CONN_IP/);
  assert.match(readFileSync("docs/FICHA-TECNICA.md", "utf8"), /MOTOR_MAX_CONN_IP/);
});
