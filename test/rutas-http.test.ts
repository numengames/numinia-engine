// SEC2: the HTTP exposure map, checked against a real server. Docs: docs/extender/rutas-http.md (the table of every route).
// (a) every public GET answers without a credential and NOTHING it says contains the server's disk paths (the data, uploads, sessions,
//     adventure, environment and world folders, or the home directory): a stranger on the internet reads these;
// (b) every route that changes something answers 401, 403 or 404 without credentials, never 2xx;
// (c) a 404 names the routes that do exist (`hay`), so an AI that guessed wrong can find the right one.
// A route that is public on purpose (/metrics, /sesiones: a reverse proxy decides who reaches them; /mundo's page) is listed in PUBLICAS: adding a
// public route means adding a line there and a row in the doc. Routes the world's features add (api.route) are listed too, from the server itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { leerClave } from "../packages/server/src/pase.ts";
import { conMundo } from "../features/mundo.ts";
import partes from "../features/servidor.ts";
import { leerMundo, escribirMundo } from "../packages/server/src/mundo.ts";

const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const HASH = "a".repeat(64);

/** Public on purpose: GET paths that answer 200 or a 404 with no credential. Each is in docs/extender/rutas-http.md. */
const PUBLICAS = ["/health", "/status", "/metrics", "/metrics.prom", "/sesiones", "/manifiesto.json", "/apps", "/llms.txt", "/leeme-ia", "/mundo", "/sonidos.json", `/a/${HASH}.glb`, "/nada-de-nada"];
/** Mutating requests with no credential at all. */
const SIN_CREDENCIAL: [string, string][] = [
  ["POST", "/agentes"], ["DELETE", "/agentes/x"], ["POST", "/habitantes"], ["DELETE", "/habitantes/x"], ["POST", "/funciones"],
  ["PUT", "/apps/x/main.ts"], ["POST", "/apps/x/recargar"], ["PUT", "/mundo/zip"], ["POST", "/mundo/zip"], ["GET", "/mundo/zip"], ["GET", "/mundo/estado"],
  ["PUT", `/a/${HASH}.glb`], ["POST", "/espejo/embed"],
];
/** Credentialed GET doors: without a credential they never answer 200. */
const PUERTAS_GET = ["/agentes", "/habitantes", "/funciones", "/apps/x/main.ts"];

async function arrancar() {
  const raiz = tmp("sec2-"), dir = (n: string) => { const d = join(raiz, n); mkdirSync(d, { recursive: true }); return d; };
  const datos = dir("datos"), subidas = dir("subidas"), sesiones = dir("sesiones"), aventura = dir("aventura"), entorno = dir("entorno");
  writeFileSync(join(aventura, "LEEME-IA.md"), "# Note for AIs\nBuild small.\n");
  const par = generateKeyPairSync("ed25519");
  const raw = Buffer.from(par.publicKey.export({ format: "jwk" }).x as string, "base64url").toString("base64url");
  const k = leerClave(raw); assert.ok(k.ok);
  const log: string[] = [];
  const srv = await startServer({
    port: 0, host: "127.0.0.1", statsMs: 60000, log: (l) => log.push(l), secret: "una-clave-de-prueba-larga", construir: "todos", version: "prueba",
    aventura, entorno, datos, subidas, sesiones, mundo: raiz, admin: "codigo-de-administracion-largo-de-prueba",
    pase: { clave: k.value, mundo: "agora-plaza" },
    features: conMundo(partes, leerMundo(entorno, (l) => log.push(l)), (l) => log.push(l), escribirMundo(entorno, (l) => log.push(l))),
  });
  return { srv, base: `http://127.0.0.1:${srv.port}`, raiz, prohibidas: [raiz, datos, subidas, sesiones, aventura, entorno, homedir(), process.env.TMPDIR ?? tmpdir()].filter((x) => x.length > 4) };
}

test("SEC2: no public GET says where the server keeps its files, and /sesiones names the folder without its path", async () => {
  const { srv, base, prohibidas } = await arrancar();
  try {
    for (const ruta of PUBLICAS) {
      const r = await fetch(base + ruta, { headers: { accept: ruta === "/metrics.prom" ? "text/plain" : "*/*" } });
      const txt = await r.text();
      assert.ok(r.status === 200 || r.status === 404, `${ruta}: ${r.status} (a public route answers 200, or 404 when this world has none)`);
      for (const p of prohibidas) assert.ok(!txt.includes(p), `GET ${ruta} says «${p}»: a disk path must never leave the server (SEC2). Name the folder or leave it out.`);
    }
    const s = await (await fetch(`${base}/sesiones`)).json() as { carpeta: unknown };
    assert.equal(s.carpeta, "sesiones", "the folder's name, not its path");
  } finally { await srv.close(); }
});

test("SEC2: a route that changes something never answers 2xx without a credential", async () => {
  const { srv, base } = await arrancar();
  try {
    for (const [metodo, ruta] of SIN_CREDENCIAL) {
      const r = await fetch(base + ruta, { method: metodo, body: metodo === "GET" ? undefined : "{}", headers: { "content-type": "application/json" } });
      await r.text();
      assert.ok([401, 403, 404].includes(r.status), `${metodo} ${ruta} without a credential answered ${r.status}: it must answer 401, 403 or 404 (docs/extender/rutas-http.md says who may call it)`);
    }
    for (const ruta of PUERTAS_GET) {
      const r = await fetch(base + ruta); await r.text();
      assert.ok([401, 403, 404].includes(r.status), `GET ${ruta} without a credential answered ${r.status}`);
    }
  } finally { await srv.close(); }
});

test("SEC2: a 404 lists the routes that exist, and the features' own routes are among them", async () => {
  const { srv, base } = await arrancar();
  try {
    const r = await fetch(`${base}/no-existe`);
    assert.equal(r.status, 404);
    const j = await r.json() as { error: string; hay: string[] };
    assert.match(j.error, /no existe GET \/no-existe/);
    for (const ruta of ["/health", "/status", "/metrics", "/sesiones", "/agentes", "/habitantes", "/funciones", "/apps", "/manifiesto.json", "/leeme-ia", "/llms.txt"]) assert.ok(j.hay.includes(ruta), `the 404 should list ${ruta}`);
    assert.ok(j.hay.some((x) => x.startsWith("GET /sonidos.json")), "a feature's route is listed with its method and feature");
  } finally { await srv.close(); }
});
