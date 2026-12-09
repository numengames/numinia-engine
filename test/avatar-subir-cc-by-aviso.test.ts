// AVL3: the page says «a loose CC BY cannot be your own avatar» BEFORE uploading, with the sentence the server uses (AVL2), and
// lets a CC BY through when this world lists it. montarAvatar needs a DOM; a small fake records listeners and text. Fixtures are
// tiny GLBs with only VRM metadata (no third-party file).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { montarAvatar } from "../apps/plaza/avatar.ts";
import { MOTIVO_CC_BY_PROPIO, MOTIVO_CC_BY_PROPIO_EN } from "../packages/server/src/vrm.ts";

type Meta = { v?: "0" | "1"; licencia?: string; url?: string };
function vrm(o: Meta = {}): Uint8Array {
  const v = o.v ?? "0";
  const meta = v === "0"
    ? { title: "fixture", author: "nobody", licenseName: o.licencia ?? "CC0", commercialUssageName: "Allow", otherLicenseUrl: "" }
    : { name: "fixture", authors: ["nobody"], licenseUrl: "https://vrm.dev/licenses/1.0/", commercialUsage: "corporation", allowRedistribution: true, otherLicenseUrl: o.url ?? "https://creativecommons.org/publicdomain/zero/1.0/" };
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
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

type Fake = { tag: string; id: string; className: string; textContent: string; type: string; files?: File[]; value: string; listeners: Map<string, () => void>; attrs: Map<string, string>; children: Fake[] };
function montar(delMundo: { sha256: string }[] = []) {
  const todos: Fake[] = [];
  const el = (tag: string): Fake => {
    const e: Fake = { tag, id: "", className: "", textContent: "", type: "", value: "", listeners: new Map(), attrs: new Map(), children: [] };
    const p = new Proxy(e, {
      get: (t, k) => {
        if (k in t) return (t as unknown as Record<string, unknown>)[k as string];
        if (k === "addEventListener") return (n: string, f: () => void) => { t.listeners.set(n, f); };
        if (k === "setAttribute") return (n: string, v: string) => { t.attrs.set(n, v); };
        if (k === "getAttribute") return (n: string) => t.attrs.get(n);
        if (k === "append" || k === "appendChild") return (...c: Fake[]) => { t.children.push(...c); };
        if (k === "classList") return { add() {}, remove() {}, toggle: () => false, contains: () => false };
        if (k === "click") return () => { /* the file picker would open */ };
        return typeof k === "string" ? () => undefined : undefined;
      },
      set: (t, k, v) => { (t as unknown as Record<string, unknown>)[k as string] = v; return true; },
    });
    todos.push(p); return p;
  };
  const g = globalThis as Record<string, unknown>;
  g.document = { createElement: (t: string) => el(t), head: el("head"), body: el("body"), getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] };
  for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) g[k] ??= () => {}; // the sheet's panel layer listens on the window (browser globals the test does not have)
  const enviados: Array<Record<string, unknown>> = [];
  const av = montarAvatar({
    session: { entity: 7, features: { send: (_f: string, _i: string, m: Record<string, unknown>) => { enviados.push(m); return { ok: true }; }, stateOf: () => new Map() } },
    catalogo: { modelos: [{ nombre: "A", url: "/a.vrm" }] } as never, origen: "http://x", billete: () => "tok",
    delMundo: delMundo.map((d, i) => ({ id: `w${i}`, nombre: `W${i}`, sha256: d.sha256, licencia: "CC-BY", credito: "someone" })) as never,
  });
  void av.panel; // the chooser is built on first use (the avatar sheet): build it so the upload button, the hint and the status line exist
  const estado = () => todos.find((e) => e.id === "avatar-estado")!.textContent;
  const entrada = todos.find((e) => e.type === "file")!;
  const subir = async (b: Uint8Array) => {
    entrada.files = [{ name: "yo.vrm", arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) } as unknown as File];
    entrada.listeners.get("change")!();
    for (let i = 0; i < 50; i++) await new Promise((r) => setTimeout(r, 5)); // let the async pick finish
  };
  return { av, todos, estado, subir, enviados };
}

async function conRed<T>(f: (llamadas: string[]) => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>, antes = g.fetch, doc = g.document;
  const llamadas: string[] = [];
  g.fetch = async (u: string, i?: { method?: string }) => { llamadas.push(`${i?.method ?? "GET"} ${u}`); return { status: i?.method === "HEAD" ? 200 : 201, json: async () => ({}) }; };
  try { return await f(llamadas); } finally { g.fetch = antes; g.document = doc; }
}

test("AVL3 page: a loose CC BY (VRM 0.x and 1.0) is refused before any request, with the server's sentence; it is announced in the status line", async () => {
  await conRed(async (llamadas) => {
    for (const b of [vrm({ licencia: "CC_BY" }), vrm({ v: "1", url: "https://creativecommons.org/licenses/by/4.0/" })]) {
      const { estado, subir, enviados } = montar();
      await subir(b);
      assert.equal(estado(), MOTIVO_CC_BY_PROPIO_EN, "the person's language (English by default) says it");
      assert.match(estado(), /has to be CC0/);
      assert.equal(enviados.length, 0, "nothing was picked");
    }
    assert.deepEqual(llamadas, [], "no HEAD, no PUT: nothing left the page");
  });
});

test("AVL3 page: the English and Spanish sentences are the server's AVL2 reason, said the same way", () => {
  assert.match(MOTIVO_CC_BY_PROPIO, /tiene que ser CC0/);
  assert.match(MOTIVO_CC_BY_PROPIO_EN, /has to be CC0/);
  assert.match(MOTIVO_CC_BY_PROPIO_EN, /avatares\.json/, "it says how to fix it");
});

test("AVL3 page: a CC0 file goes up and is picked; a CC BY the world lists is picked too (no refusal)", async () => {
  await conRed(async (llamadas) => {
    const cc0 = vrm({ licencia: "CC0" });
    const a = montar();
    await a.subir(cc0);
    assert.match(a.estado(), /^Avatar: your \.vrm/);
    assert.equal(a.enviados.length, 1);
    assert.ok(llamadas.some((l) => l.startsWith("HEAD ") && l.includes(sha(cc0))));

    const ccby = vrm({ licencia: "CC_BY" });
    const b = montar([{ sha256: sha(ccby) }]);
    await b.subir(ccby);
    assert.match(b.estado(), /^Avatar: your \.vrm/, "listed by the world: the page lets it through, as the server does");
    assert.equal(b.enviados.length, 1);
  });
});

test("AVL3 page: the licence hint sits before the file picker, is tied to the upload button for screen readers, and the button is a real button", () => {
  const g = globalThis as Record<string, unknown>, doc = g.document;
  try {
    const { todos } = montar();
    const aviso = todos.find((e) => e.id === "avatar-aviso-licencia")!;
    assert.match(aviso.textContent, /has to be CC0/);
    const boton = todos.find((e) => e.tag === "button" && e.attrs.get("aria-describedby") === "avatar-aviso-licencia");
    assert.ok(boton, "the upload button is described by the hint");
    assert.equal(boton!.type, "button", "keyboard-reachable native button");
  } finally { g.document = doc; }
});
