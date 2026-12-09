// AVL2: a person's OWN avatar must be CC0. The server accepts CC BY uploads too (a world may list one in entorno/avatares.json,
// AVL1), so `avatar.elegir` must tell a CC BY the world lists from a loose CC BY upload: the first is pickable, the second is
// refused with a short reason. Fixtures are tiny GLBs built here (VRM metadata only); no third-party file is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import type { ClientPart } from "../packages/feature/src/index.ts";
import { startServer } from "../packages/server/src/server.ts";
import { signer } from "../packages/server/src/secret.ts";
import { infoVrm, motivoAvatarPropio } from "../packages/server/src/vrm.ts";
import avatarServer from "../features/avatar/server.ts";
import avatarClient from "../features/avatar/client.ts";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));
const MOTOR = { build: "dev", commit: "0".repeat(40), imagen: "" };

type Meta = { v?: "0" | "1"; licencia?: string; url?: string; titulo?: string };
/** A tiny .vrm: a GLB with only its JSON chunk, 12 triangles, and the VRM meta given. */
function vrm(o: Meta = {}): Uint8Array {
  const v = o.v ?? "0";
  const meta = v === "0"
    ? { title: o.titulo ?? "fixture", author: "nobody", licenseName: o.licencia ?? "CC0", commercialUssageName: "Allow", otherLicenseUrl: o.url ?? "" }
    : { name: o.titulo ?? "fixture", authors: ["nobody"], licenseUrl: "https://vrm.dev/licenses/1.0/", commercialUsage: "corporation", allowRedistribution: true, otherLicenseUrl: o.url ?? "https://creativecommons.org/publicdomain/zero/1.0/" };
  const json = {
    asset: { version: "2.0" }, accessors: [{ count: 36 }, { count: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] }],
    extensions: v === "0" ? { VRM: { meta, humanoid: { humanBones: [{ bone: "hips", node: 0 }] } } } : { VRMC_vrm: { meta, humanoid: { humanBones: { hips: { node: 0 } } } } },
  };
  const texto = new TextEncoder().encode(JSON.stringify(json)), pad = (4 - (texto.length % 4)) % 4, cuerpo = new Uint8Array(texto.length + pad).fill(0x20);
  cuerpo.set(texto);
  const out = new Uint8Array(20 + cuerpo.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, cuerpo.length, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(cuerpo, 20);
  return out;
}
const bytes = (s: string) => new TextEncoder().encode(s).length;

test("AVL2 rule: CC0 passes; a loose CC BY (VRM 0.x and 1.0) is refused with a short reason; the world's own listing passes; others say why", () => {
  assert.equal(motivoAvatarPropio(infoVrm(vrm({ licencia: "CC0" })), false), null);
  assert.equal(motivoAvatarPropio(infoVrm(vrm({ v: "1" })), false), null);
  for (const b of [vrm({ licencia: "CC_BY" }), vrm({ v: "1", url: "https://creativecommons.org/licenses/by/4.0/" })]) {
    const m = motivoAvatarPropio(infoVrm(b), false);
    assert.match(m ?? "", /CC BY/); assert.match(m ?? "", /tiene que ser CC0/); assert.match(m ?? "", /avatares\.json/, "it says how to fix it");
    assert.ok(bytes(m!) <= 160, "fits the event's 160 bytes");
    assert.equal(motivoAvatarPropio(infoVrm(b), true), null, "the same file, listed by the world, is fine");
  }
  for (const otra of ["CC_BY_NC", "Other", ""]) {
    const m = motivoAvatarPropio(infoVrm(vrm({ licencia: otra })), false);
    assert.match(m ?? "", /no vale como tuyo/, otra); assert.ok(bytes(m!) <= 160, otra);
  }
  const roto = motivoAvatarPropio(infoVrm(new Uint8Array(0)), false);
  assert.match(roto ?? "", /no se puede leer/); assert.ok(bytes(roto!) <= 160);
  assert.equal(motivoAvatarPropio(infoVrm(new Uint8Array(0)), true), null, "a listed file was checked at start; the rule does not re-judge it");
});

test("AVL2 feature: elegir stores a pick the host allows and refuses (announced, nothing stored) one it does not; no hook = as before", () => {
  const libre = "a".repeat(64), suelto = "b".repeat(64), listado = "c".repeat(64);
  const motivo = "ese avatar es CC BY y el mundo no lo lista: tu avatar propio tiene que ser CC0";
  const keeper = (): GuestKeeper & { token: string | null } => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };
  const mundo = (conGancho: boolean) => {
    const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [avatarServer], log: () => {}, identitySign: signer("una-clave-de-prueba-larga"),
      activo: () => true, ...(conGancho ? { avatarPropio: (h: string) => (h === suelto ? motivo : null) } : {}) });
    const t = inst.join(0), s = new ClientSession(t, { features: [avatarClient as ClientPart], identity: keeper() });
    const pump = () => { for (let i = 0; i < 2; i++) { t.flush(); inst.tick(); t.flush(); } };
    pump();
    return { s, pump };
  };
  const elegir = (w: ReturnType<typeof mundo>, h: string) => { w.s.features.send("avatar", "elegir", { tipo: "subido", modelo: 0, sha: h, ext: "vrm" }); w.pump(); return w.s.features.stateOf("avatar").get(String(w.s.entity)); };
  const w = mundo(true);
  assert.equal(elegir(w, suelto), undefined, "the loose CC BY is not stored");
  assert.equal(w.s.features.announcements.at(-1)?.text, motivo, "the person hears why");
  assert.equal((elegir(w, libre) as { sha: string }).sha, libre, "a CC0 upload is stored");
  assert.equal((elegir(w, listado) as { sha: string }).sha, listado, "a CC BY the world lists is stored");
  const sin = mundo(false);
  assert.equal((elegir(sin, suelto) as { sha: string }).sha, suelto, "a host without the hook allows, as before AVL2");
});

test("AVL2 server: the real hook reads the file — CC0 passes, a loose CC BY upload is refused, the same CC BY listed in entorno/avatares.json passes", async () => {
  const cc0 = vrm({ titulo: "libre" }), listado = vrm({ licencia: "CC_BY", titulo: "listado" }), suelto = vrm({ licencia: "CC_BY", titulo: "suelto" }), nc = vrm({ licencia: "CC_BY_NC", titulo: "nc" });
  const mundo = tmp("avatar-propio-"), activos = join(mundo, "activos"), entorno = join(mundo, "entorno");
  mkdirSync(activos, { recursive: true }); mkdirSync(entorno, { recursive: true });
  for (const b of [cc0, listado, suelto, nc]) writeFileSync(join(activos, `${sha(b)}.vrm`), b);
  writeFileSync(join(entorno, "entorno.json"), "{}");
  writeFileSync(join(entorno, "avatares.json"), JSON.stringify({ schema: "numinia-engine/avatares-mundo@1", avatares: [{ id: "listado", nombre: "Listado", sha256: sha(listado), licencia: "CC-BY-4.0", credito: "Fixture author (CC BY). Unchanged." }] }));
  const log: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", log: (l) => log.push(l), statsMs: 60_000, motor: MOTOR, subidas: activos, entorno });
  try {
    const hook = srv.inst.opts.avatarPropio!;
    assert.equal(typeof hook, "function", "the server wires the hook");
    assert.equal(hook(sha(cc0), "vrm"), null);
    assert.equal(hook(sha(listado), "vrm"), null, "listed by the world: pickable although CC BY");
    assert.match(hook(sha(suelto), "vrm") ?? "", /CC BY y el mundo no lo lista/, "the same licence, not listed: refused");
    assert.match(hook(sha(nc), "vrm") ?? "", /no vale como tuyo/);
    assert.equal(hook(sha(cc0), "glb"), null, "only a .vrm has a licence to read here");
    assert.match(hook("d".repeat(64), "vrm") ?? "", /no se puede leer/, "a sha with no file is never allowed by this rule (api.activo refuses it first)");
  } finally { await srv.close(); }
  // a world without the listing: the CC BY is just a loose upload
  const sin = await startServer({ port: 0, host: "127.0.0.1", log: () => {}, statsMs: 60_000, motor: MOTOR, subidas: activos, entorno: null });
  try { assert.match(sin.inst.opts.avatarPropio!(sha(listado), "vrm") ?? "", /CC BY/); assert.equal(sin.inst.opts.avatarPropio!(sha(cc0), "vrm"), null); } finally { await sin.close(); }
});
