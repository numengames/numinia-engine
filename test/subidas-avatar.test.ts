// AVL1: the server checks the licence (and size) of an uploaded avatar itself — PUT /a/<sha256>.vrm — not only the page that
// uploads it. Fixtures are built here (tiny GLBs with VRM metadata); no third-party file is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { infoVrm, revisarVrmSubido, TRIANGULOS_MAX_VRM } from "../packages/server/src/vrm.ts";
import type { InfoVrm } from "../packages/server/src/vrm.ts";
import { signer } from "../packages/server/src/secret.ts";
import { emitir, today } from "../packages/instance/src/identidad.ts";

const SECRETO = "una-clave-de-prueba-larga";
const BILLETE = emitir(signer(SECRETO), "abcdefgh2345", today());
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const tmp = (p: string) => mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), p));

type Meta = { triangulos?: number; v?: "0" | "1"; licencia?: string; url?: string; comercial?: boolean; redistribuir?: boolean; titulo?: string };
/** A tiny .vrm: a GLB with only its JSON chunk, `triangulos` triangles in one primitive, and the VRM meta given. */
function vrm(o: Meta = {}): Uint8Array {
  const v = o.v ?? "0", triangulos = o.triangulos ?? 12;
  const meta = v === "0"
    ? { title: o.titulo ?? "fixture", author: "nobody", licenseName: o.licencia ?? "CC0", commercialUssageName: o.comercial === false ? "Disallow" : "Allow", otherLicenseUrl: o.url ?? "" }
    : { name: o.titulo ?? "fixture", authors: ["nobody"], licenseUrl: "https://vrm.dev/licenses/1.0/", commercialUsage: o.comercial === false ? "personalNonProfit" : "corporation", allowRedistribution: o.redistribuir !== false, otherLicenseUrl: o.url ?? "https://creativecommons.org/publicdomain/zero/1.0/" };
  const json = {
    asset: { version: "2.0" }, accessors: [{ count: triangulos * 3 }, { count: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }] }],
    extensions: v === "0" ? { VRM: { meta, humanoid: { humanBones: [{ bone: "hips", node: 0 }] } } } : { VRMC_vrm: { meta, humanoid: { humanBones: { hips: { node: 0 } } } } },
  };
  const texto = new TextEncoder().encode(JSON.stringify(json)), pad = (4 - (texto.length % 4)) % 4, cuerpo = new Uint8Array(texto.length + pad).fill(0x20);
  cuerpo.set(texto);
  const out = new Uint8Array(20 + cuerpo.length), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, cuerpo.length, true); dv.setUint32(16, 0x4e4f534a, true);
  out.set(cuerpo, 20);
  return out;
}
const info = (b: Uint8Array): InfoVrm => { const r = infoVrm(b); assert.ok(r.ok); return (r as { ok: true; value: InfoVrm }).value; };

test("AVL1 rule: CC0 and CC BY pass (VRM 0.x and 1.0); NC/SA/ND, «Other», nothing, no commercial use, too many triangles each say why", () => {
  assert.deepEqual(revisarVrmSubido(info(vrm({ licencia: "CC0" }))), []);
  assert.deepEqual(revisarVrmSubido(info(vrm({ licencia: "CC_BY" }))), []);
  assert.deepEqual(revisarVrmSubido(info(vrm({ v: "1" }))), []);
  assert.deepEqual(revisarVrmSubido(info(vrm({ v: "1", url: "https://creativecommons.org/licenses/by/4.0/" }))), []);
  assert.deepEqual(revisarVrmSubido(info(vrm({ triangulos: TRIANGULOS_MAX_VRM }))), [], "exactly the cap passes");
  for (const otra of ["CC_BY_NC", "CC_BY_SA", "CC_BY_ND", "Redistribution_Prohibited", "Other", ""]) {
    const p = revisarVrmSubido(info(vrm({ licencia: otra })));
    assert.equal(p.length, 1, otra); assert.equal(p[0].path, "meta.license");
    assert.match(p[0].message, /solo se aceptan avatares CC0 o CC BY/); assert.match(p[0].message, /o elige un avatar CC0/, "it says how to fix it");
  }
  assert.equal(revisarVrmSubido(info(vrm({ v: "1", url: "https://creativecommons.org/licenses/by-nc/4.0/" })))[0].path, "meta.license");
  assert.equal(revisarVrmSubido(info(vrm({ comercial: false })))[0].path, "meta.commercialUssageName");
  assert.equal(revisarVrmSubido(info(vrm({ v: "1", redistribuir: false })))[0].path, "meta.allowRedistribution");
  assert.equal(revisarVrmSubido(info(vrm({ triangulos: TRIANGULOS_MAX_VRM + 1 })))[0].path, "meshes");
});

test("AVL1 server: PUT of a CC0 .vrm is stored; a non-free, non-commercial, too heavy or licence-less one is refused 422 with the reason and never written", async () => {
  const dir = tmp("subidas-avl1-"), log: string[] = [];
  const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, secret: SECRETO, construir: "todos", subidas: dir, log: (l) => log.push(l) });
  const subir = (b: Uint8Array) => fetch(`http://127.0.0.1:${srv.port}/a/${sha(b)}.vrm`, { method: "PUT", body: b as unknown as BodyInit, headers: { authorization: `Bearer ${BILLETE}`, "content-type": "model/gltf-binary" } });
  try {
    const libre = vrm({ titulo: "libre" });
    const r = await subir(libre);
    assert.equal(r.status, 201, JSON.stringify(await r.clone().json())); assert.equal((await r.json()).nuevo, true);
    assert.ok(existsSync(join(dir, `${sha(libre)}.vrm`)), "the free avatar is on disk");
    assert.equal((await subir(libre)).status, 200, "the same file again is the usual 200, not new");
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/a/${sha(libre)}.vrm`, { method: "HEAD" })).status, 200);
    const credito = vrm({ licencia: "CC_BY", titulo: "con credito" });
    assert.equal((await subir(credito)).status, 201, "CC BY is a licence a world may carry");

    const malos: [string, Uint8Array, RegExp][] = [
      ["non-free licence", vrm({ licencia: "CC_BY_NC", titulo: "nc" }), /solo se aceptan avatares CC0 o CC BY/],
      ["«Other» licence", vrm({ licencia: "Other", titulo: "otra" }), /solo se aceptan avatares CC0 o CC BY/],
      ["VRM 1.0 NC deed", vrm({ v: "1", url: "https://creativecommons.org/licenses/by-nc/4.0/", titulo: "nc1" }), /solo se aceptan avatares CC0 o CC BY/],
      ["no licence at all", vrm({ v: "1", url: "", titulo: "ninguna" }), /ninguna|solo se aceptan/],
      ["no commercial use", vrm({ comercial: false, titulo: "nocom" }), /no permite el uso comercial/],
      ["too many triangles", vrm({ triangulos: TRIANGULOS_MAX_VRM + 1, titulo: "pesado" }), /triángulos/],
    ];
    for (const [que, b, re] of malos) {
      const x = await subir(b), cuerpo = await x.json();
      assert.equal(x.status, 422, que); assert.match(cuerpo.error, /^El avatar no vale: /, que); assert.match(cuerpo.error, re, que);
      assert.ok(Array.isArray(cuerpo.issues) && cuerpo.issues.length > 0, `${que}: issues with paths`);
      assert.equal(existsSync(join(dir, `${sha(b)}.vrm`)), false, `${que}: never written`);
    }
    assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith(".vrm")).sort(), [`${sha(libre)}.vrm`, `${sha(credito)}.vrm`].sort(), "only the two accepted files are there");
    assert.ok(log.some((l) => /\[subidas\] rechazo el avatar/.test(l)), "the refusal is in the log");
  } finally { await srv.close(); }
});

test("AVL1 server: every house avatar passes the same check (the library never becomes un-uploadable)", () => {
  const casa = new URL("../activos/avatares/", import.meta.url);
  for (const f of readdirSync(casa).filter((n) => n.endsWith(".vrm"))) {
    const i = infoVrm(new Uint8Array(readFileSync(new URL(f, casa))));
    assert.ok(i.ok, f);
    assert.deepEqual((i.ok ? revisarVrmSubido(i.value) : []).map((x) => x.message), [], f);
  }
});
