// feature: the plug for game features (J7). A feature is one folder under features/: a declaration
// (pure data: intents, events, state), a server part and a client part. The engine never imports a
// feature; the composition roots in tools/layers.json "_composition" (server main.ts, cli describe.ts,
// apps/plaza/main.ts) pass them in as lists.
// Wire, additive, only when a server runs features: CATALOG (JSON, once per join), FEATURE (one intent
// or event, fields packed by their schema), STATE (one shared key set or deleted). Recipe: docs/EXTENDER.md.
// Accessibility (V1) is part of the declaration, not an extra: every verb has a spoken name, every event says
// what a person hears and reads (or that it is silent), and whatever a feature puts in the world carries a
// card (role, name, description, importance). Screen readers, the engine's voice and AI agents read the same.
import type { Issue } from "../../core/src/index.ts";
import { defineSchema, validate } from "../../schema/src/index.ts";
import type { Field, Schema } from "../../schema/src/index.ts";
import { MSG, BitWriter, BitReader, writeFields, readFields } from "../../net/src/index.ts";
import type { Fields } from "../../net/src/index.ts";
import { AVISOS_EN } from "./avisos-en.ts";
import { validarAjustes } from "./ajustes.ts";
import type { AjusteDecl } from "./ajustes.ts";
export type { AjusteDecl } from "./ajustes.ts"; // N2: the settings a feature declares (format and validation: ajustes.ts)

export type { Fields } from "../../net/src/index.ts";
export type Level = "base" | "mejorado" | "frontera";
export type Rate = { perSecond: number; burst: number };

// ---------- accessibility (V1): the same card feeds screen readers, the engine's voice and AI agents ----------
/** What a thing in the world is. Screen readers say it; agents filter by it. */
export const ROLES = ["persona", "puerta", "boton", "cartel", "objeto", "lugar", "salida", "criatura", "punto", "pantalla", "asiento"] as const;
/** The engine's sound set (V6 gives each a real sound). Every announcement has one: no notice without sound. */
export const SOUNDS = ["suave", "aviso", "exito", "error", "paso", "campana", "magia"] as const;
export type Role = (typeof ROLES)[number];
export type Sound = (typeof SOUNDS)[number];
/** 0 ambient · 1 normal · 2 important · 3 safety (V3 speaks the higher first and may cut the lower). */
export type Importance = 0 | 1 | 2 | 3;
/** What a person hears (sound) and reads (text) when an event happens. `{field}` puts a field's value in the text. */
export type Announce = { text: string; sound: Sound; importance?: Importance; at?: [string, string]; who?: string };
/** A thing a feature puts in the world (its shared state). `{key}` and `{field}` work in name and description. */
export type Card = { role: Role; name: string; description?: string; importance?: Importance; sound?: Sound; actions?: string[]; at?: [string, string]; interact?: Interact;
  /** The name of a `bool` state field: while it is true in an entry, that entry has no card (not in `cards()`, not in `reachable()`, not within `api.within`).
   * For a thing that is in the world's state but must not be perceived or used (a person the world's file hides until a button shows it). */
  hiddenWhen?: string;
  /** P4b: the English of the card's text, for a page in English (the text above is what an `es` page reads). Only the description: a name is data and is the same in both. Same `{field}` holes. */
  en?: { description?: string } };
/** The entry's value says it is hidden by its card's `hiddenWhen` field. */
const tarjetaOculta = (c: Card | undefined, v: Record<string, unknown> | undefined): boolean => !!c?.hiddenWhen && v?.[c.hiddenWhen] === true;
/** J4: something a person uses from close by (talk to someone, take a thing, open a door). The page shows «E: <prompt>»
 * for the nearest one in reach (a button on touch screens) and sends `intent` with the thing's state key in the
 * intent's text field `key`; the server checks the distance again (`api.within`). `radius`: metres, or the name of a
 * numeric state field (each thing its own). */
export type Interact = { intent: string; prompt: string; radius: number | string; key: string;
  /** J4: seconds to hold the key/button/trigger before it fires (a progress ring while held); undefined/0 = instant. */
  hold?: number };
export const INTERACT_RADIUS_MAX = 16;   // J4: metres
export const INTERACT_SLACK_M = 1.5;     // J4: the server allows this much more than the page (latency, prediction)
/** Reach in height (vertical worlds): a thing whose state carries a numeric `y` (metres, its feet or its shelf) is in
 * reach only when the player's feet are within this many metres of it, so a person one floor up is out of reach from
 * below. The same number on the server (`api.within`) and on the page (`reachable`); a jump is 1.5 m. */
export const ALCANCE_ALTURA_M = 2.5;
/** The height rule: true when the thing has no `y` (any height) or the player stands within ALCANCE_ALTURA_M of it. A
 * player of unknown height stands on the ground (0). */
export const alAlcanceEnAltura = (playerY: number | undefined, thingY: unknown): boolean =>
  typeof thingY !== "number" || !Number.isFinite(thingY) || Math.abs((playerY ?? 0) - thingY) <= ALCANCE_ALTURA_M;
export type IntentDecl = { describe: string; fields: Fields; rate?: Rate; spoken: string };
export type EventDecl = { describe: string; fields: Fields; announce: Announce | "silent" };
export type MessageDecl = { describe: string; fields: Fields; rate?: Rate; spoken?: string; announce?: Announce | "silent" };
export const SPOKEN_MAX = 40, ANNOUNCE_MAX = 140, CARD_NAME_MAX = 60;
export type FeatureDecl = {
  id: string;            // lowercase, e.g. "gestos"; it names the folder too
  version: number;       // bump it when a message or the state changes shape
  describe: string;      // one line for people and LLMs
  level?: Level;         // base (everyone) · mejorado · frontera (FUNCIONALIDADES.md)
  intents?: Record<string, IntentDecl>;    // client -> server: the verbs a player or an agent can use
  events?: Record<string, EventDecl>;      // server -> client
  state?: { describe: string; fields: Fields; card?: Card; persist?: boolean; radius?: number }; // radius (J9): things (entries set with `at`) reach players within it // shared state by key, replicated to every client; card = it is a thing in the world; persist = survives restarts (S4)
  store?: { describe: string };            // S4: server-only data that survives restarts (inventories, who claimed what and when); never sent to pages
  ajustes?: AjusteDecl[];                  // N2: settings this feature offers in the menu, in its own group (page side only; read with view.ajuste)
};
export type Feature = Readonly<Required<Pick<FeatureDecl, "id" | "version" | "describe" | "level">> & Omit<FeatureDecl, "level"> & { issues: Issue[] }>;

export const DEFAULT_RATE: Rate = { perSecond: 4, burst: 8 };
export const STORE_VALUE_MAX = 4096;      // bytes of JSON per stored key (S4)
export const STORE_KEYS_MAX = 10_000;     // keys per feature store (S4)
export const STATE_RADIUS_M = 64;         // J9: a thing in the world (state set with `at`) reaches players this close, by default
export const STATE_REFRESH_TICKS = 10;    // J9: who has which things is recomputed every 0.5 s as people move
export const FORGET_FACTOR = 1.25;        // J9: a thing a player has is forgotten only past radius × 1.25 (no flapping at the edge)
export const NEAR_RADIUS_M = 32;          // default reach of an event sent { near }
export const QUEUE_PER_PLAYER = 32;       // intents waiting for the next tick, per player
export const STATE_KEY_BYTES = 64;
export const RESERVED_PATHS = ["/health", "/metrics", "/ws"];
export const RAYO_RATE: Rate = { perSecond: 4, burst: 8 }; // M6 h12: same cap as an intent (DISENO-M6 §4.1)
export const RAYO_MAX_M = 50;             // M6 h12: how far a ray reaches when a feature does not say
const TICK_HZ = 20;                        // same as sim; repeated to keep this package below sim

/** M6 h8: a point through an object's own scale, turn (YXZ, degrees) and position — the same rotation
 * `cajaEnMundo` (features/objetos/server.ts) applies to a box's 8 corners, generalised to any number of points,
 * so both a box and a `malla`'s .glb triangles land in world space through the one piece of maths (R-1: reuse, not
 * repeat). Plain floats, not fixed point: this builds world geometry (a box, a collision mesh), never a sim
 * decision, and lives below `sim` in the layers (`feature` cannot import it) — `packages/server` quantizes its
 * own output with `quantizeTriangles` before it reaches the simulation. */
export function transformarPuntos(xyz: ArrayLike<number>, o: { x?: unknown; y?: unknown; z?: unknown; rx?: unknown; ry?: unknown; rz?: unknown; sx?: unknown; sy?: unknown; sz?: unknown }): Float64Array {
  const R = Math.PI / 180, [ax, ay, az] = [Number(o.rx) * R, Number(o.ry) * R, Number(o.rz) * R];
  const [cx, sx_] = [Math.cos(ax), Math.sin(ax)], [cy, sy_] = [Math.cos(ay), Math.sin(ay)], [cz, sz_] = [Math.cos(az), Math.sin(az)];
  const SX = Number(o.sx), SY = Number(o.sy), SZ = Number(o.sz), OX = Number(o.x), OY = Number(o.y), OZ = Number(o.z);
  const n = (xyz.length / 3) | 0, out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = xyz[i * 3] * SX, y = xyz[i * 3 + 1] * SY, z = xyz[i * 3 + 2] * SZ;
    [x, y] = [x * cz - y * sz_, x * sz_ + y * cz];   // roll (z), then pitch (x), then yaw (y): three's "YXZ" order
    [y, z] = [y * cx - z * sx_, y * sx_ + z * cx];
    [x, z] = [x * cy + z * sy_, -x * sy_ + z * cy];
    out[i * 3] = x + OX; out[i * 3 + 1] = y + OY; out[i * 3 + 2] = z + OZ;
  }
  return out;
}

const ID = /^[a-z][a-z0-9-]{1,31}$/, NAME = /^[a-z][a-zA-Z0-9]{0,31}$/;

function checkFields(fields: Fields, path: string, issues: Issue[]): void {
  if (typeof fields !== "object" || fields === null) { issues.push({ path, message: "fields must be an object (field name -> Field)" }); return; }
  for (const [k, f] of Object.entries(fields)) {
    const p = `${path}.${k}`;
    if (!NAME.test(k)) issues.push({ path: p, message: "field names: lowercase letter first, letters and digits, e.g. 'gesto'" });
    if (f.kind === "int" && !(Number.isInteger(f.min) && Number.isInteger(f.max) && f.min <= f.max)) issues.push({ path: p, message: "int needs integer min <= max" });
    else if (f.kind === "fixed" && !(f.step > 0 && f.min < f.max)) issues.push({ path: p, message: "fixed needs min < max and step > 0" });
    else if (f.kind === "enum" && !(Array.isArray(f.values) && f.values.length >= 1 && f.values.length <= 256 && new Set(f.values).size === f.values.length)) issues.push({ path: p, message: "enum needs 1-256 different words in values" });
    else if (f.kind === "text" && !(Number.isInteger(f.maxBytes) && f.maxBytes >= 1 && f.maxBytes <= 512)) issues.push({ path: p, message: "text needs maxBytes between 1 and 512" });
    else if (!["int", "fixed", "bool", "enum", "text"].includes((f as Field).kind)) issues.push({ path: p, message: "kind must be int, fixed, bool, enum or text" });
  }
}

const HOW = "(accessibility, docs/extender/lo-que-toda-funcion-declara.md)";
const holes = (t: string) => [...t.matchAll(/\{([a-zA-Z0-9]+)\}/g)].map((m) => m[1]);
function checkTemplate(t: unknown, max: number, names: string[], path: string, issues: Issue[], what: string): void {
  if (typeof t !== "string" || t.trim().length === 0 || t.length > max) { issues.push({ path, message: `${what}: 1-${max} characters ${HOW}` }); return; }
  for (const h of holes(t)) if (!names.includes(h)) issues.push({ path, message: `{${h}} is not a field here (fields: ${names.join(", ") || "none"})` });
}
function checkWhere(fields: Fields, at: unknown, who: unknown, path: string, issues: Issue[]): void {
  const num = (k: unknown) => typeof k === "string" && (fields[k]?.kind === "fixed" || fields[k]?.kind === "int");
  if (at !== undefined && !(Array.isArray(at) && at.length === 2 && at.every(num))) issues.push({ path: `${path}.at`, message: "at: [xField, zField], two numeric fields (metres) of this message" });
  if (who !== undefined && !(typeof who === "string" && fields[who]?.kind === "int")) issues.push({ path: `${path}.who`, message: "who: the name of an int field that holds an entity (the person it is about)" });
}
const okImportance = (i: unknown) => i === undefined || i === 0 || i === 1 || i === 2 || i === 3;
/** J4: an interactive thing names one of its feature's intents, the text field that gets the thing's key, a prompt and a reach. */
function checkInteract(decl: FeatureDecl, it: Interact, path: string, issues: Issue[]): void {
  const intent = decl.intents?.[String(it?.intent)];
  if (!intent) { issues.push({ path: `${path}.intent`, message: `'${String(it?.intent)}' is not an intent of this feature (the verb a person uses on the thing)` }); return; }
  if (intent.fields?.[it.key]?.kind !== "text") issues.push({ path: `${path}.key`, message: `the name of a text field of '${it.intent}' that receives the thing's key, e.g. key: "pnj"` });
  const sf = decl.state?.fields ?? {};
  checkTemplate(it.prompt, SPOKEN_MAX, ["key", ...Object.keys(sf)], `${path}.prompt`, issues, "what the page shows after «E:», e.g. \"hablar con {nombre}\"");
  const r = it.radius;
  if (typeof r === "number" ? !(r >= 0.5 && r <= INTERACT_RADIUS_MAX) : !(typeof r === "string" && (sf[r]?.kind === "fixed" || sf[r]?.kind === "int"))) issues.push({ path: `${path}.radius`, message: `metres between 0.5 and ${INTERACT_RADIUS_MAX}, or the name of a numeric state field` });
  if (!decl.state?.card?.at) issues.push({ path, message: "a thing used from close by needs its place: card.at: [xField, zField]" });
}

/** Declare a feature. Never throws: problems are listed in `issues` and the runtime skips that feature. */
export function defineFeature(decl: FeatureDecl): Feature {
  const issues: Issue[] = [];
  const id = String(decl.id ?? "");
  if (!ID.test(id)) issues.push({ path: "id", message: "lowercase id of 2-32 chars, e.g. 'gestos'" });
  if (!(Number.isInteger(decl.version) && decl.version >= 1)) issues.push({ path: `${id}.version`, message: "version must be an integer >= 1" });
  if (!decl.describe) issues.push({ path: `${id}.describe`, message: "say in one line what it does (people and LLMs read it)" });
  for (const kind of ["intents", "events"] as const) {
    for (const [name, m] of Object.entries(decl[kind] ?? {})) {
      const p = `${id}.${kind}.${name}`;
      if (!NAME.test(name)) issues.push({ path: p, message: "message names: lowercase letter first, e.g. 'hacer'" });
      if (!m.describe) issues.push({ path: `${p}.describe`, message: "say in one line what it means" });
      checkFields(m.fields, `${p}.fields`, issues);
      const mm = m as MessageDecl;
      if (mm.rate && !(mm.rate.perSecond > 0 && mm.rate.burst >= 1)) issues.push({ path: `${p}.rate`, message: "rate needs perSecond > 0 and burst >= 1" });
      if (kind === "intents") {
        if (typeof mm.spoken !== "string" || !mm.spoken.trim() || mm.spoken.length > SPOKEN_MAX) issues.push({ path: `${p}.spoken`, message: `say the verb as a person says it aloud, 1-${SPOKEN_MAX} characters, e.g. spoken: "saludar" ${HOW}` });
      } else {
        const a = mm.announce;
        if (a === "silent") continue;
        if (!a || typeof a !== "object") { issues.push({ path: `${p}.announce`, message: `say what a person hears and reads: announce: { text: "Alguien saluda", sound: "suave" }, or announce: "silent" if nothing can be seen or heard ${HOW}` }); continue; }
        const names = Object.keys(m.fields ?? {});
        checkTemplate(a.text, ANNOUNCE_MAX, names, `${p}.announce.text`, issues, "the text a screen reader says");
        if (!SOUNDS.includes(a.sound)) issues.push({ path: `${p}.announce.sound`, message: `one of the engine's sounds: ${SOUNDS.join(", ")} (no notice without a sound)` });
        if (!okImportance(a.importance)) issues.push({ path: `${p}.announce.importance`, message: "0 ambient, 1 normal, 2 important, 3 safety" });
        checkWhere(m.fields ?? {}, a.at, a.who, `${p}.announce`, issues);
      }
    }
  }
  if (decl.store !== undefined && !decl.store?.describe) issues.push({ path: `${id}.store.describe`, message: "say in one line what is kept (people and agents read it)" });
  if (decl.state?.persist !== undefined && typeof decl.state.persist !== "boolean") issues.push({ path: `${id}.state.persist`, message: "persist: true or false" });
  if (decl.state?.radius !== undefined && !(typeof decl.state.radius === "number" && decl.state.radius >= 8 && decl.state.radius <= 2000)) issues.push({ path: `${id}.state.radius`, message: "radius: metres between 8 and 2000 (who receives the things this feature puts in the world)" });
  if (decl.state) {
    checkFields(decl.state.fields, `${id}.state.fields`, issues);
    const c = decl.state.card, p = `${id}.state.card`;
    if (c !== undefined) {
      const names = ["key", ...Object.keys(decl.state.fields ?? {})];
      if (!ROLES.includes(c.role)) issues.push({ path: `${p}.role`, message: `what it is: ${ROLES.join(", ")}` });
      checkTemplate(c.name, CARD_NAME_MAX, names, `${p}.name`, issues, "its name, as said aloud");
      if (c.description !== undefined) checkTemplate(c.description, ANNOUNCE_MAX, names, `${p}.description`, issues, "a short description");
      if (c.en !== undefined) { if (c.en.description !== undefined) checkTemplate(c.en.description, ANNOUNCE_MAX, names, `${p}.en.description`, issues, "its description in English"); if (c.en.description === undefined) issues.push({ path: `${p}.en`, message: "en: { description } the English of the card's description" }); }
      if (!okImportance(c.importance)) issues.push({ path: `${p}.importance`, message: "0 ambient, 1 normal, 2 important, 3 safety" });
      if (c.sound !== undefined && !SOUNDS.includes(c.sound)) issues.push({ path: `${p}.sound`, message: `one of: ${SOUNDS.join(", ")}` });
      for (const v of c.actions ?? []) if (!decl.intents?.[v]) issues.push({ path: `${p}.actions`, message: `'${v}' is not an intent of this feature` });
      checkWhere(decl.state.fields ?? {}, c.at, undefined, p, issues);
      if (c.hiddenWhen !== undefined && decl.state.fields?.[c.hiddenWhen]?.kind !== "bool") issues.push({ path: `${p}.hiddenWhen`, message: "the name of a bool field of this state: while it is true the thing has no card and cannot be used" });
      if (c.interact !== undefined) checkInteract(decl, c.interact, `${p}.interact`, issues);
    }
  }
  if (decl.ajustes !== undefined) issues.push(...validarAjustes(decl.ajustes, `${id}.ajustes`, id)); // N2: settings, each with its spoken name
  return Object.freeze({ ...decl, id, level: decl.level ?? "base", issues });
}

// ---------- catalog: what the server runs, sent once per join; agents read their verbs here ----------
export type CatalogEntry = { index: number; feature: string; kind: "intent" | "event"; name: string; describe: string; fields: Fields; rate?: Rate; spoken?: string; announce?: Announce | "silent" };
export type CatalogFeature = { id: string; version: number; describe: string; level: Level; intents: CatalogEntry[]; events: CatalogEntry[]; state: { describe: string; fields: Fields; card?: Card; radius?: number } | null };
export type Catalog = { schema: "numinia-engine/catalog@1"; features: CatalogFeature[] };
type Entry = CatalogEntry & { schema: Schema };

/** Number every message: features in list order, then intents, then events, in declaration order. */
export function buildCatalog(features: readonly Feature[], log: (l: string) => void = () => {}): { catalog: Catalog; entries: Entry[]; used: Feature[] } {
  const entries: Entry[] = [], out: CatalogFeature[] = [], used: Feature[] = [], seen = new Set<string>();
  for (const f of features) {
    if (f.issues.length) { log(`[funciones] '${f.id}' no se carga: ${f.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); continue; }
    if (seen.has(f.id)) { log(`[funciones] '${f.id}' está dos veces en la lista; uso la primera`); continue; }
    seen.add(f.id); used.push(f);
    const cf: CatalogFeature = { id: f.id, version: f.version, describe: f.describe, level: f.level, intents: [], events: [], state: f.state ? { describe: f.state.describe, fields: f.state.fields, ...(f.state.card ? { card: f.state.card, radius: f.state.radius ?? STATE_RADIUS_M } : {}) } : null };
    for (const kind of ["intent", "event"] as const) {
      for (const [name, m] of Object.entries((kind === "intent" ? f.intents : f.events) ?? {})) {
        const mm = m as MessageDecl;
        const e: Entry = { index: entries.length, feature: f.id, kind, name, describe: m.describe, fields: m.fields, ...(kind === "intent" ? { rate: mm.rate ?? DEFAULT_RATE, spoken: mm.spoken } : { announce: mm.announce }), schema: defineSchema(`${f.id}.${name}`, f.version, m.fields) };
        entries.push(e);
        const { schema: _s, ...plain } = e;
        (kind === "intent" ? cf.intents : cf.events).push(plain);
      }
    }
    out.push(cf);
  }
  return { catalog: { schema: "numinia-engine/catalog@1", features: out }, entries, used };
}

const utf8enc = new TextEncoder(), utf8dec = new TextDecoder();
export function encodeCatalog(c: Catalog): Uint8Array {
  const json = utf8enc.encode(JSON.stringify(c));
  const out = new Uint8Array(json.length + 1); out[0] = MSG.CATALOG; out.set(json, 1); return out;
}
export function decodeCatalog(bytes: Uint8Array): Catalog | null {
  try { const c = JSON.parse(utf8dec.decode(bytes.subarray(1))); return c?.schema === "numinia-engine/catalog@1" && Array.isArray(c.features) ? c : null; }
  catch { return null; }
}

/** FEATURE: type, message index (16 bits), then the fields in declaration order. */
export function encodeFeatureMessage(index: number, fields: Fields, value: Record<string, unknown>): Uint8Array {
  const w = new BitWriter(16); w.write(MSG.FEATURE, 8); w.write(index, 16); writeFields(w, fields, value); return w.finish();
}
export const featureIndex = (bytes: Uint8Array): number => (bytes.length >= 3 ? (bytes[1] << 8) | bytes[2] : -1);
export function decodeFeatureMessage(bytes: Uint8Array, fields: Fields): Record<string, unknown> | null {
  const r = new BitReader(bytes); r.read(8); r.read(16); return readFields(r, fields);
}

/** STATE: type, feature position in the catalog (16 bits), op (1 set, 2 delete), key, value if set. */
const KEY: Fields = { key: { kind: "text", maxBytes: STATE_KEY_BYTES } };
export function encodeState(featurePos: number, key: string, fields: Fields | null, value?: Record<string, unknown>): Uint8Array {
  const w = new BitWriter(32); w.write(MSG.STATE, 8); w.write(featurePos, 16); w.write(value ? 1 : 2, 8);
  writeFields(w, KEY, { key }); if (value && fields) writeFields(w, fields, value); return w.finish();
}
export function decodeState(bytes: Uint8Array, fieldsOf: (pos: number) => Fields | null): { pos: number; key: string; value: Record<string, unknown> | null } | null {
  const r = new BitReader(bytes); r.read(8);
  const pos = r.read(16), op = r.read(8), k = readFields(r, KEY);
  if (!k || (op !== 1 && op !== 2)) return null;
  if (op === 2) return { pos, key: String(k.key), value: null };
  const fields = fieldsOf(pos); if (!fields) return null;
  const value = readFields(r, fields);
  return value ? { pos, key: String(k.key), value } : null;
}

// ---------- server side ----------
/** S4: what a feature had saved (state entries and store entries) and how changes are recorded. The server
 * gives a file-backed one (packages/server/src/datos.ts); without one, everything lives in memory only. */
export type Saved = { version: number; state: [string, { value: Msg; at?: { x: number; z: number } }][]; store: [string, unknown][] };
export type StorageOp = { op: "s"; key: string; value: Msg; at?: { x: number; z: number } } | { op: "sd"; key: string } | { op: "k"; key: string; value: unknown } | { op: "kd"; key: string };
export interface FeatureStorage {
  load(feature: string): Saved | null; record(feature: string, version: number, op: StorageOp): void;
  /** Optional: fold this feature's journal into a fresh snapshot at the next flush, so values that were replaced or deleted no longer sit in the files (a migration of a secret). */
  purgar?(feature: string): void;
}
/** E6: the fields the simulation's solid boxes are made of (U10's `solidsFrom`: `solido: true` and the world box). */
const CAJA = ["bx0", "by0", "bz0", "bx1", "by1", "bz1"] as const;
/** E6: what of a state value the solid boxes see: null when it is not `solido: true`, else its box numbers as one
 * string. `solidsFrom` reads nothing else (besides the key, which a set or delete never changes), so two values with
 * the same `cajaSolida` give the same boxes. Kept per entry when it is set, so a piece that edits the object it got
 * from `state.get` in place and sets it again still counts as a change. */
export function cajaSolida(v: Msg | undefined): string | null {
  if (v?.solido !== true) return null;
  let s = "";
  for (const k of CAJA) s += `${String(v[k])}\u0000`;
  return s;
}
export type ServerHost = {
  /** Connected entities, join order. Read-only: the instance hands out one shared (frozen) array, rebuilt only when
   * someone joins or leaves (E6), so the runtime's own walks copy nothing. */
  players(): readonly number[];
  position(entity: number): { x: number; y: number; z: number } | null; // metres (y = the feet's height); null if gone
  send(entity: number, bytes: Uint8Array): void;                // reliable, in order
  tick(): number;
  log(line: string): void;
  sign?(text: string): string;                                  // HMAC of `text` with the server's secret; "" when there is none
  storage?: FeatureStorage;                                     // S4: where persisted state and stores live (none = memory only)
  who?(entity: number): { id: string; nombre: string } | null;  // I1: the guest behind an entity (null for bots)
  puede?(entity: number, accion: string): boolean;              // H1: may this player do this ("construir"…)? none = no. H3 makes it roles
  activo?(sha256: string, ext: string): boolean;                // H9: is there a file /a/<sha256>.<ext> on this server? none = no
  avatarPropio?(sha256: string, ext: string): string | null;    // AVL2: may this uploaded file be a person's OWN avatar? null = yes, else why not; none = null
  medidas?(sha256: string, ext: string): { ancho: number; alto: number } | null; // U12: a picture's size in pixels; none = null
  trazoPuntos?(sha256: string): number | null;                  // J18b: how many points the stroke file /a/<sha256>.trazo holds; none = null
  visible?(entity: number): readonly number[];                  // J3: who this player's page draws (its last snapshot); none = []
  aventura?(carpeta: string): { fichero: string; texto: string }[]; // J5: the adventure's text files in one folder (AVENTURA_DIR); none = []
  recibo?(d: BienFirmable): string;                             // N10: a good's ownership receipt signed by the world (server/recibos.ts); none = ""
  verificarRecibo?(token: string): ReciboLeido;                 // N10: check any world's receipt (its key is inside); none = refused
  emisor?(): string;                                            // N10: the public key this world signs receipts with; none = ""
  teletransportar?(entity: number, cerca: { x: number; y: number; z: number }, o?: Teletransporte): { x: number; y: number; z: number } | null; // N16: the instance moves an avatar to a free spot; none = null
  volverASeguro?(entity: number): boolean;                      // D-045: the instance orders an avatar back to its last safe spot (next step, recorded); none = false
  vueltas?(): Vuelta[];                                         // D-045: the returns the instance made since the last call (drained); none = []
  /** M6 h12: a ray from this player's eyes (its position plus eye height) in direction `dir` (need not be unit length),
   * up to `max` metres, against the world's collision mesh (M6: no mesh set yet = always null). The runtime itself
   * rate-limits calls (RAYO_RATE): the host need not count them. */
  rayo?(entity: number, dir: { x: number; y: number; z: number }, max: number): RayHit | null;
  /** H2 historia 5: make an avatar do something on purpose (api.ordenar); none = always false. */
  ordenar?(entity: number, orden: Orden): boolean;
  /** condiciones/c5: is this avatar inside the bubble, reading the world's norms? (none = false) */
  leyendoNormas?(entity: number): boolean;
  /** MIS-248: write a fact into the world's book of events (evento@1; no person field exists). none = the book is off. */
  hecho?(tipo: string, datos?: Record<string, unknown>): void;
  /** asiento: is this avatar seated (the simulation's MODO_SENTADO, which a stick or a jump ends by itself)? (none = false) */
  sentado?(entity: number): boolean;
  /** impulso: is this avatar standing on its floor (not rising, not falling)? (none = true: nobody is known to be in the air) */
  enSuelo?(entity: number): boolean;
  /** burbujas: the voice relay asks this per frame (none = no bubbles: voice by nearness only). */
  vozBurbujas?(v: VozBurbujas | null): void;
};
/** burbujas: how the voice relay sees the bubbles of the world. `de(e)` = the bubble a person is in (an index ≥ 0) or -1, worked out once per tick (O(1) per frame);
 * `abierta(b)` = that bubble only widens (people near it outside also hear those inside) instead of isolating. */
export type VozBurbujas = { de(entity: number): number; abierta(burbuja: number): boolean };
/** M6 h12: where a ray stopped — metres, and the unit normal of the surface it hit, facing the ray. */
export type RayHit = { x: number; y: number; z: number; nx: number; ny: number; nz: number; distancia: number };
/** D-045: a return the instance made: who, where to (metres) and why (caida = fell under the world's floor, pedido = asked). */
export type Vuelta = { entity: number; x: number; y: number; z: number; motivo: "caida" | "pedido" };
/** N16: how the instance looks for a free spot (rings in metres, 0 = the point; heading 0-7 from +z; most metres down). */
export type Teletransporte = { radios?: readonly number[]; rumbo?: number; caida?: number };
/** H2 historia 5: what `api.ordenar` can make an avatar do (D-041's cable turns a trigger into one of these). `poner` is
 * D-045's quadruple by another name; `cerca` is `teletransportar` (a free spot is found first); the other four are H2
 * historias 2-4's QUIETO/EMPUJAR/SENTAR/VOLAR. */
export type Orden =
  | { poner: { x: number; y: number; z: number } }
  | { cerca: { x: number; y: number; z: number }; radios?: readonly number[]; rumbo?: number; caida?: number }
  | { quieto: number } // seconds, > 0
  | { empujar: { vx: number; vy: number; vz: number } } // m/s
  | { sentar: { x: number; y: number; z: number; rumbo?: number } } // degrees
  | { volar: boolean };
/** N10 (bienes digitales): what a feature asks the world to sign — the good (id = 24 hex, unique per world), its owner
 * (the guest id), the quest it came from and the instant (ISO 8601 UTC). The world adds v, tipo, mundo and emisor. */
export type BienFirmable = { id: string; objeto: { id: string; nombre: string; descripcion: string; modelo: string; licencia: string }; dueno: string; mision: string; instante: string };
/** A receipt read: valid (its payload, its sha256 and whether THIS world signed it) or why not. */
export type ReciboLeido = { ok: true; recibo: BienFirmable & { v: 1; tipo: "bien"; mundo: string; emisor: string }; huella: string; nuestro: boolean } | { ok: false; motivo: string };
/** Who gets an event: everyone, one player, the players near a player or a point, or (J3) "server": no page, only
 * the server-side listeners of other features (`api.listen`), e.g. a command typed in the chat. `only` (J3b): exactly
 * these players (those not connected are skipped), one encoded message for all of them; `silent: true` = the
 * server-side listeners do not hear it again (they already heard this line when it was first emitted). */
export type Scope = "all" | "server" | { to: number } | { only: readonly number[]; silent?: boolean } | { all: true; except: number[] } | { near: number | { x: number; z: number }; radius?: number; except?: number[] }; // F1 `except`: these players never get it (someone they blocked)
export const LISTEN_DEPTH = 4;            // J3: events that trigger events that trigger events… stop here
export type HttpRequest = { method: "GET" | "POST"; path: string; params: Record<string, string>; query: Record<string, string>; body: string };
/** `cache`: qué poner en `cache-control` (S6: una tabla que no cambia mientras el motor vive se puede guardar un
 *  rato). Sin decir nada, `no-store`: una respuesta de una función del motor suele depender de quién pregunta.
 *  `cors: true`: cualquier origen puede leerla (solo datos públicos, como los ficheros /a/), p. ej. la página de dev,
 *  que vive en otro puerto que su servidor. */
export type HttpReply = { status?: number; type?: "json" | "html" | "text"; cache?: string; cors?: boolean; body: unknown };
export type Msg = Record<string, unknown>;
export type ServerApi = {
  readonly id: string;
  /** A player asked for something. Already validated against the declaration and rate-limited. */
  on(intent: string, fn: (from: number, msg: Msg) => void): void;
  /** Tell players something. Returns how many got it. */
  emit(event: string, msg: Msg, scope: Scope): number;
  /** Shared state by key, validated against the declared state, sent to everyone (and to whoever joins later). `at` is kept for area-of-interest scoping later (J9). */
  state: { get(key: string): Msg | undefined; set(key: string, value: Msg, opts?: { at?: { x: number; z: number } }): boolean; delete(key: string): void; keys(): string[] };
  /** S4: server-only data that survives restarts (declare `store` first). JSON values up to STORE_VALUE_MAX bytes, STORE_KEYS_MAX keys. Never sent to pages. */
  store: { get(key: string): unknown; set(key: string, value: unknown): boolean; delete(key: string): void; keys(): string[];
    /** Rewrite this feature's saved files from what the store holds now, dropping every older value of a key (the files keep a journal of changes, so a replaced or deleted secret would otherwise stay in it until it is folded). Use it once after migrating a secret; no-op without a data folder. */
    purge?(): void };
  /** An HTTP route on the instance's own port (e.g. the URL a QR opens). Paths like "/e/:token". */
  route(method: "GET" | "POST", path: string, fn: (req: HttpRequest) => HttpReply): void;
  onJoin(fn: (entity: number) => void): void;
  /** I1: the page showed who it is (a guest id that stays the same across visits). Key per-person data by `who.id`, never by entity. */
  onIdentify(fn: (entity: number, who: { id: string; nombre: string }) => void): void;
  /** identidad/i1: a guest's first numinia.com pass. Without this hook the engine moves every store key `…:<guest>` (and
   * `…:<guest>~n` pages) under `sub`, joining with `fusionar` when `sub` already had it. Declare it only when the owner
   * lives inside the values (bienes) or an in-memory cache must follow (inventario, misiones); then do the whole move. */
  onAdoptar(fn: (invitado: string, sub: string) => void): void;
  /** Read-only look at the shared state of ANOTHER feature on this server (its keys and values, as every page gets them).
   * For a piece that must know what the world holds before it decides (the cable's «Decirlo» lists the real objects).
   * Never writes; a feature this server does not have gives an empty view. */
  estadoDe(feature: string): { keys(): string[]; get(key: string): Msg | undefined };
  /** I1: the guest behind an entity, or null (bots, or before onIdentify). */
  who(entity: number): { id: string; nombre: string } | null;
  onLeave(fn: (entity: number) => void): void;
  onTick(fn: (tick: number) => void): void;
  players(): readonly number[];
  /** Where a player stands, in metres: x, z and `y` (the feet's height; 0 on the flat ground). null if gone. */
  position(entity: number): { x: number; y: number; z: number } | null;
  tick(): number;
  log(line: string): void;
  /** 24 hex characters: HMAC-SHA256 of `text` with the server's secret (env MOTOR_SECRET, 16+ characters). "" when the server has no secret: refuse whatever needed it. Use it to sign URLs/tokens; features cannot import node:crypto. */
  sign(text: string): string;
  /** H1: may this player do this? Actions today: "construir" (place, move, delete things in the world). The server
   * decides with the world's roles (H3; @todos building or not is stored in the world: MOTOR_CONSTRUIR only seeds a
   * new one, then /construir). Ask it on every intent that changes the world; never trust the page. */
  puede(entity: number, accion: string): boolean;
  /** H9: is there a file /a/<sha256>.<ext> on this server — the house library or something a builder uploaded?
   * (ext defaults to "glb"). Read-only; ask it before putting a model in the world. */
  activo(sha256: string, ext?: string): boolean;
  /** AVL2: may the file /a/<sha256>.<ext> be a person's OWN avatar? null = yes; otherwise the reason it is not (short text, to
   * announce to that person). The server answers with the file's own licence: a CC0 avatar passes; a CC BY one passes only if
   * the world lists it (entorno/avatares.json, with its credit). A host that does not answer allows (null). Ask it before storing
   * a person's pick of an uploaded avatar; a world's own listing and a house avatar never go through it. Read-only. */
  avatarPropio(sha256: string, ext?: string): string | null;
  /** U12: how many pixels a picture on this server measures (png, jpg, webp: read from the file's header, never from a
   * page), or null (not here, not a picture). A phone photo turned by its EXIF orientation is measured standing. */
  medidas(sha256: string, ext: string): { ancho: number; alto: number } | null;
  /** J18b: how many points the brush stroke /a/<sha256>.trazo holds (the file this server checked on upload), or null (not here, not a stroke).
   * The server prices a stroke with it (objetos: strokes per person, triangles per world). */
  trazoPuntos(sha256: string): number | null;
  /** J3: hear an event of another feature (or your own) on the server, e.g. ("chat", "orden") for commands or
   * ("chat", "dicho") for near chat (an AI inhabitant, P5). Runs inside that emit; return true if you handled it.
   * Text inside is untrusted: never put it in an agent's instructions (STD-050). */
  listen(feature: string, event: string, fn: (msg: Msg) => boolean | void): void;
  /** J3: the entities this player's page draws now (its last snapshot: the area of interest, at most K). */
  visible(entity: number): readonly number[];
  /** J5: the text files an adventure ships in one of its folders (`<AVENTURA_DIR>/<carpeta>/`, sorted by name; the
   * server's own folder, never the page's). Read-only and unvalidated: check them against your format. [] without one. */
  aventura(carpeta: string): { fichero: string; texto: string }[];
  /** J4: is this player within reach of this thing of yours (its card's interact radius plus INTERACT_SLACK_M, and, when
   * the thing's state has a `y`, within ALCANCE_ALTURA_M of it in height)? Ask it on every intent a thing receives: the
   * page shows the prompt, the server decides. */
  within(entity: number, key: string): boolean;
  /** N10: the world's signed proof that a good belongs to `d.dueno` ("nb1.…", Ed25519, packages/server/src/recibos.ts),
   * or "" when the world has no secret (MOTOR_SECRET): then give no good. No chain, no wallet: a receipt anyone checks. */
  recibo(d: BienFirmable): string;
  /** N10: check a receipt from this world or any other (the signer's public key is inside; `nuestro` = signed here). */
  verificarRecibo(token: string): ReciboLeido;
  /** N10: the public key this world signs its receipts with («ed25519:<43>»), "" when it signs none. */
  emisor(): string;
  /** N16: put this player at the first free spot near `cerca` (metres): the INSTANCE moves the avatar (the only door into
   * the simulation a feature has: inside the world, on a floor at most `caida` m below, overlapping no solid). Returns where
   * it stands, or null (gone, no free spot, a server without it): nothing moved. Decide first whether they may go. */
  teletransportar(entity: number, cerca: { x: number; y: number; z: number }, o?: Teletransporte): { x: number; y: number; z: number } | null;
  /** D-045: put this player back on the last spot where they stood on a floor (or the world's `vuelta` point). The INSTANCE
   * does it at the next step with a recorded order (replayable). Returns false when nothing will move (gone, already on the
   * way, no safe spot known). The return itself arrives through `onVuelta` (the instance also returns people on its own
   * when they fall under the world's `sueloMinimo`). */
  volverASeguro(entity: number): boolean;
  /** D-045: the instance put someone back on a safe spot (after a fall, or because a feature asked): say it to the page. */
  onVuelta(fn: (v: Vuelta) => void): void;
  /** M6 h12: a ray from this player's eyes in direction `dir` (need not be unit length), up to `max` metres (default
   * RAYO_MAX_M), against the world's collision mesh — the house's eyes for a thing that reaches out: darts, fishing,
   * a teleport beam, construir's own picker. Rate-limited per player (RAYO_RATE: 4/s, burst 8); over budget returns
   * null, same as a miss. Returns null when nothing is hit, the player is gone, or the world has no mesh yet. */
  rayo(entity: number, dir: { x: number; y: number; z: number }, max?: number): RayHit | null;
  /** H2 historia 5: make an avatar do something on purpose — frozen, pushed, seated, flying, put somewhere (`poner`)
   * or near somewhere (`cerca`, like `teletransportar`). The server decides (R-1): false when the avatar is gone, a
   * number is out of range (`quieto` over QUIETO_MAX seconds, `empujar` over IMPULSO_MAX m/s) or (`volar: true`)
   * this avatar may not fly (entorno.json's `vuelo`, or a grant from another feature) — said once in the log.
   * Everything else queues for the next step (ORDENES_TICK_MAX per tick; the rest wait their turn, in order). */
  ordenar(entity: number, orden: Orden): boolean;
  /** condiciones/c5: is this person still inside the bubble, reading the world's norms? Nothing may touch them while they are (the instance refuses
   * `empujar`, `quieto` and `sentar` on them already; a feature that hurts or moves people another way asks this first). Always false with the gate off. */
  leyendoNormas(entity: number): boolean;
  /** MIS-248: tell the world's book of events that something happened (`aventura.paso`, `criatura.abatida`…). World-level facts only: the book has no field for a person and refuses one. Off (book not switched on) = nothing happens; never throws. */
  hecho(tipo: string, datos?: Record<string, unknown>): void;
  /** asiento: is this person seated now? The simulation stands them up by itself on a stick or a jump (or a push): a feature that seats people asks this to know they left the seat. */
  sentado(entity: number): boolean;
  /** impulso: is this person standing on the floor (the simulation's `onFloor`: not rising, not falling)? The jump and the air dash ask it. true on a server that cannot tell. */
  enSuelo(entity: number): boolean;
  /** burbujas: tell the voice relay which bubble each person is in (null = none: the relay is as it always was). The relay decides, per frame, on this table; the feature keeps it up to date once per tick. */
  vozBurbujas(v: VozBurbujas | null): void;
  /** M6 h13: every player within `radio` metres (3D, feet to feet+y) of a point — the house's hand for "who is near
   * this spot" (a pressure plate, an explosion, a gathering point); M20's scripts will use it too. `capas` is reserved
   * for M20's object catalog: today only players exist here ("jugador"), so it has no effect yet, same shape as a
   * feature declaring a layer later would expect. */
  overlapSphere(x: number, y: number, z: number, radio: number, capas?: readonly string[]): number[];
  /** M6 h13: a standing sphere zone (metres); returns its id (pass it to zonaQuitar when the feature is done with it,
   * e.g. a quest step that ends). Every zone a feature registers is checked every tick against every connected
   * player; who crosses it fires onZona. A zone a feature never removes lives for the server's life — keep the count
   * small (tens, not thousands: M20 will want a spatial index for more). */
  zona(forma: { x: number; y: number; z: number; radio: number }): string;
  /** M6 h13: stop checking a zone (its id from `zona`). Players inside it do NOT get a `sale` first — if that matters, call
   * `overlapSphere` yourself first and emit it as a feature event. */
  zonaQuitar(id: string): void;
  /** M6 h13: a player crossed a registered zone's boundary: "entra" the tick they first land inside, "sale" the tick
   * they are no longer inside (moved out, or disconnected). Order across zones in one tick is not guaranteed. */
  onZona(fn: (entity: number, zona: string, tipo: "entra" | "sale") => void): void;
};
export type ServerPart = { feature: Feature; side: "server"; setup: (api: ServerApi) => void };
export const serverPart = (feature: Feature, setup: (api: ServerApi) => void): ServerPart => ({ feature, side: "server", setup });

type Route = { method: string; parts: string[]; feature: string; fn: (req: HttpRequest) => HttpReply };
type Entry2 = { value: Msg; at?: { x: number; z: number }; bytes?: Uint8Array; caja?: string | null }; // bytes: the STATE message, encoded once (H1: a zone's list goes to everyone who enters) · caja: its `cajaSolida` (E6)

/** J9: the things one feature has put in the world, in square cells as wide as its radius, so "what is near
 * this player" looks at 9 cells instead of every thing. */
export class NearIndex {
  readonly radius: number;
  private readonly cells = new Map<string, Set<string>>();
  private readonly cellOf = new Map<string, string>();
  constructor(radius: number) { this.radius = radius; }
  get size(): number { return this.cellOf.size; }
  private cell(cx: number, cz: number): string { return `${cx},${cz}`; }
  put(key: string, at: { x: number; z: number }): void {
    this.remove(key);
    const c = this.cell(Math.floor(at.x / this.radius), Math.floor(at.z / this.radius));
    let s = this.cells.get(c);
    if (!s) this.cells.set(c, (s = new Set()));
    s.add(key); this.cellOf.set(key, c);
  }
  remove(key: string): void {
    const c = this.cellOf.get(key);
    if (c === undefined) return;
    const s = this.cells.get(c)!; s.delete(key); if (s.size === 0) this.cells.delete(c);
    this.cellOf.delete(key);
  }
  /** Keys in the 3×3 cells around a point: everything within `radius` is among them. */
  around(x: number, z: number): string[] {
    const cx = Math.floor(x / this.radius), cz = Math.floor(z / this.radius), out: string[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const s = this.cells.get(this.cell(cx + dx, cz + dz)); if (s) for (const k of s) out.push(k); }
    return out;
  }
}

/** B2: what one feature's hook cost in the LAST tick (ms, wall clock) and how often it threw since start. The instance's
 * server reads these right after each tick (server/metrics.ts CosteTick); nothing here keeps history. */
export type CosteGancho = { pieza: string; gancho: "intent" | "tick" | "vuelta" | "cerca"; ms: number; errores: number };

/** identidad/i1: two progresses of one person, joined so nothing is lost: arrays are the union (in order, the `sub` side
 * first), numbers the larger one (a quest's `paso`, a counter: the more advanced wins), objects key by key, and for the
 * rest `sub`'s value stays unless it is empty. Pure; exported so a feature's own onAdoptar can use the same rule. */
export function fusionar(a: unknown, b: unknown): unknown {
  if (Array.isArray(a) && Array.isArray(b)) { const vistos = new Set(a.map((x) => JSON.stringify(x))); return [...a, ...b.filter((x) => !vistos.has(JSON.stringify(x)))]; }
  if (typeof a === "number" && typeof b === "number") return Math.max(a, b);
  if (a && b && typeof a === "object" && typeof b === "object") {
    const o: Record<string, unknown> = { ...(a as Record<string, unknown>) };
    for (const [k, v] of Object.entries(b as Record<string, unknown>)) o[k] = k in o ? fusionar(o[k], v) : v;
    return o;
  }
  return a === undefined || a === null || a === "" ? b : a;
}
/** identidad/i1: the generic move of one store: every key `<p>:<invitado>` or `<p>:<invitado>~n` goes to the same key
 * with `sub`, joined with `fusionar` if `sub` already had it. Returns how many keys moved. A joined value past
 * STORE_VALUE_MAX stays as it was (both keys kept: nothing lost, said in the log). */
export function adoptarClaves(store: Pick<ServerApi["store"], "get" | "set" | "delete" | "keys">, invitado: string, sub: string): number {
  let n = 0;
  const sufijo = `:${invitado}`;
  for (const k of store.keys()) {
    const i = k.lastIndexOf(sufijo), resto = i < 0 ? null : k.slice(i + sufijo.length);
    if (resto === null || (resto !== "" && !/^~\d+$/.test(resto))) continue;
    const destino = `${k.slice(0, i)}:${sub}${resto}`;
    const v = store.get(destino) === undefined ? store.get(k) : fusionar(store.get(destino), store.get(k));
    if (store.set(destino, v)) { store.delete(k); n++; }
  }
  return n;
}

export class ServerRuntime {
  readonly catalog: Catalog;
  /** B2: one slot per feature and hook kind that runs inside tick(), in registration order (see CosteGancho). */
  readonly costes: CosteGancho[] = [];
  private readonly costeDe = new Map<string, CosteGancho>();
  private coste(pieza: string, gancho: CosteGancho["gancho"]): CosteGancho {
    const k = `${pieza}\u0000${gancho}`;
    let c = this.costeDe.get(k);
    if (!c) { c = { pieza, gancho, ms: 0, errores: 0 }; this.costeDe.set(k, c); this.costes.push(c); }
    return c;
  }
  readonly active: boolean;
  readonly stats = { received: 0, dropped: 0, bad: 0, events: 0, errors: 0 };
  private readonly host: ServerHost;
  private readonly entries: Entry[];
  private readonly catalogBytes: Uint8Array;
  private readonly handlers = new Map<number, { feature: string; fn: (from: number, msg: Msg) => void; coste: CosteGancho }>();
  private readonly hooks: { join: [string, (e: number) => void][]; leave: [string, (e: number) => void][]; tick: [string, (t: number) => void, CosteGancho][]; identify: [string, (e: number, w: { id: string; nombre: string }) => void][]; vuelta: [string, (v: Vuelta) => void, CosteGancho][]; zona: [string, (e: number, zona: string, tipo: "entra" | "sale") => void][]; adoptar: Map<string, (invitado: string, sub: string) => void> } = { join: [], leave: [], tick: [], identify: [], vuelta: [], zona: [], adoptar: new Map() };
  private readonly almacenes = new Map<string, ServerApi["store"]>(); // identidad/i1: every feature's store, for adoptar
  private readonly zonas = new Map<string, { x: number; y: number; z: number; radio: number }>(); // M6 h13
  private readonly zonaDentro = new Map<string, Set<number>>(); // M6 h13: who was inside each zone last tick
  private zonaSeq = 0;
  private readonly routeList: Route[] = [];
  private readonly shared = new Map<string, Map<string, Entry2>>();
  /** U10: grows on every shared-state change (the instance looks at the mesh's entries again when it moves, D2). */
  stateVersion = 0;
  /** E6: grows only on a shared-state change the solid boxes can see: a thing that is or was `solido: true` set with
   * another box (`cajaSolida`), turned solid or not, or deleted. A counter ticking, a door's text or a creature losing
   * coherencia leaves it alone, so the instance redoes `solidsFrom` only when this moves. */
  solidsVersion = 0;
  /** U10: every shared-state entry of every feature, as [key, value] (keys prefixed by the feature id). */
  *allState(): Generator<[string, Msg]> { for (const [f, t] of this.shared) for (const [k, e] of t) yield [`${f}:${k}`, e.value]; }
  private readonly near = new Map<string, { index: NearIndex; pos: number; fields: Fields; table: Map<string, Entry2>; coste: CosteGancho }>(); // J9
  private readonly known = new Map<number, Map<string, Set<string>>>(); // J9: player -> feature -> things it has
  private queue: { from: number; entry: Entry; msg: Msg }[] = [];
  private readonly waiting = new Map<number, number>();
  private readonly buckets = new Map<number, Map<number, { tokens: number; tick: number }>>();
  private readonly rayoBuckets = new Map<number, { tokens: number; tick: number }>(); // M6 h12
  private readonly failed = new Set<string>();
  private readonly listeners = new Map<string, { feature: string; fn: (msg: Msg) => boolean | void }[]>(); // J3: "feature.event" -> server-side listeners
  private depth = 0;

  constructor(parts: readonly ServerPart[], host: ServerHost) {
    this.host = host;
    const built = buildCatalog(parts.map((p) => p.feature), host.log);
    this.catalog = built.catalog; this.entries = built.entries;
    this.catalogBytes = encodeCatalog(this.catalog);
    for (const p of parts) {
      if (!built.used.includes(p.feature)) continue;
      try { p.setup(this.api(p.feature)); }
      catch (e) { this.fail(p.feature.id, "al arrancar", e); }
    }
    this.active = built.used.length > 0;
  }

  /** B2: errors per feature since start, every hook and setup included (the log only says the first one per hook). */
  readonly erroresDe = new Map<string, number>();
  private fail(feature: string, where: string, e: unknown): void {
    this.stats.errors++;
    this.erroresDe.set(feature, (this.erroresDe.get(feature) ?? 0) + 1);
    const key = `${feature}:${where}`;
    if (!this.failed.has(key)) { this.failed.add(key); this.host.log(`[funciones] '${feature}' falló ${where}: ${String((e as Error)?.message ?? e)} (el resto sigue)`); }
  }
  private entry(feature: string, kind: "intent" | "event", name: string): Entry | undefined {
    return this.entries.find((e) => e.feature === feature && e.kind === kind && e.name === name);
  }
  private recipients(scope: Scope): number[] {
    if (scope === "server") return [];
    if (typeof scope === "object" && "only" in scope) return scope.only.filter((e) => !!this.host.position(e)); // J3b: a list chosen by the feature (chat's crowd cap)
    if (typeof scope === "object" && "to" in scope) return this.host.position(scope.to) ? [scope.to] : []; // in the world = connected; no list scan (J3 sends names one by one)
    const all = this.host.players();
    if (scope === "all") return all.slice();
    const except = scope.except?.length ? scope.except : null;
    if ("all" in scope) return except ? all.filter((e) => !except.includes(e)) : all.slice();
    const c = typeof scope.near === "number" ? this.host.position(scope.near) : scope.near;
    if (!c) return [];
    const r2 = (scope.radius ?? NEAR_RADIUS_M) ** 2;
    return all.filter((e) => { if (except?.includes(e)) return false; const p = this.host.position(e); return !!p && (p.x - c.x) ** 2 + (p.z - c.z) ** 2 <= r2; });
  }

  /** M6 h12: api.rayo, rate-limited per player (a token bucket like an intent's, but shared across every feature:
   * one player asking through two functions still spends from the same budget). Over budget: null, like a miss. */
  private rayo(entity: number, dir: { x: number; y: number; z: number }, max = RAYO_MAX_M): RayHit | null {
    const now = this.host.tick();
    let b = this.rayoBuckets.get(entity);
    if (!b) this.rayoBuckets.set(entity, (b = { tokens: RAYO_RATE.burst, tick: now }));
    b.tokens = Math.min(RAYO_RATE.burst, b.tokens + ((now - b.tick) * RAYO_RATE.perSecond) / TICK_HZ); b.tick = now;
    if (b.tokens < 1) return null;
    b.tokens -= 1;
    try { return this.host.rayo?.(entity, dir, max) ?? null; } catch (e) { this.fail("rayo", "en api.rayo", e); return null; }
  }

  /** M6 h13: every connected player within `radio` metres (3D) of a point. `capas` is accepted and ignored today
   * (reserved for M20: only the "jugador" layer exists until the object catalog lands). */
  private overlapSphere(x: number, y: number, z: number, radio: number): number[] {
    const r2 = radio * radio, out: number[] = [];
    for (const e of this.host.players()) {
      const p = this.host.position(e);
      if (p && (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 <= r2) out.push(e);
    }
    return out;
  }

  /** M6 h13: every registered zone against every connected player; who newly is/isn't inside fires onZona.
   * O(zonas × players) per tick — fine for the tens of zones a quest/scene needs; M20 can index this further. */
  private tickZonas(): void {
    if (!this.zonas.size) return;
    for (const [zid, f] of this.zonas) {
      const prev = this.zonaDentro.get(zid)!, now = new Set(this.overlapSphere(f.x, f.y, f.z, f.radio));
      for (const e of now) if (!prev.has(e)) for (const [id, fn] of this.hooks.zona) { try { fn(e, zid, "entra"); } catch (err) { this.fail(id, "en onZona", err); } }
      for (const e of prev) if (!now.has(e)) for (const [id, fn] of this.hooks.zona) { try { fn(e, zid, "sale"); } catch (err) { this.fail(id, "en onZona", err); } }
      this.zonaDentro.set(zid, now);
    }
  }

  private api(f: Feature): ServerApi {
    const id = f.id, log = (l: string) => this.host.log(`[${id}] ${l}`);
    const pos = this.catalog.features.findIndex((c) => c.id === id);
    const stateSchema = f.state ? defineSchema(`${id}.state`, f.version, f.state.fields) : null;
    const table = new Map<string, Entry2>();
    this.shared.set(id, table);
    const index = f.state ? new NearIndex(f.state.radius ?? STATE_RADIUS_M) : null;
    if (index && f.state) this.near.set(id, { index, pos, fields: f.state.fields, table, coste: this.coste(id, "cerca") });
    // S4: bring back what was saved. State values are checked against today's schema: a value that no longer
    // fits (the feature changed shape) is dropped and counted, never sent to anyone.
    const persist = !!f.state?.persist, keeps = persist || !!f.store, storage = this.host.storage;
    const saved = keeps && storage ? storage.load(id) : null;
    if (keeps && !storage) log("sin carpeta de datos: lo que guarda esta función se pierde al reiniciar (DATOS_DIR)");
    const box = new Map<string, unknown>(f.store && saved ? saved.store : []);
    if (saved && persist && stateSchema) {
      let dropped = 0;
      for (const [k, s] of saved.state) { const v = validate(stateSchema, s.value); if (v.ok) { table.set(k, s.at ? { value: v.value, at: s.at, caja: cajaSolida(v.value) } : { value: v.value, caja: cajaSolida(v.value) }); if (s.at) index?.put(k, s.at); } else dropped++; }
      if (dropped) log(`${dropped} claves guardadas ya no cumplen el esquema (versión ${saved.version} → ${f.version}): no se cargan`);
    }
    if (saved) log(`recupero lo guardado: ${table.size} claves de estado, ${box.size} del almacén`);
    const save = (op: StorageOp) => storage?.record(id, f.version, op);
    const keyOk = (key: string, what: string) => { if (key.length === 0 || new TextEncoder().encode(key).length > STATE_KEY_BYTES) { log(`${what}: la clave debe tener 1-${STATE_KEY_BYTES} bytes`); return false; } return true; };
    const api: ServerApi = {
      id,
      on: (intent, fn) => {
        const e = this.entry(id, "intent", intent);
        if (!e) { log(`on('${intent}'): no está declarado en intents (hay: ${Object.keys(f.intents ?? {}).join(", ") || "ninguno"})`); return; }
        this.handlers.set(e.index, { feature: id, fn, coste: this.coste(id, "intent") });
      },
      emit: (event, msg, scope) => {
        const e = this.entry(id, "event", event);
        if (!e) { log(`emit('${event}'): no está declarado en events`); return 0; }
        const v = validate(e.schema, msg);
        if (!v.ok) { log(`emit('${event}') no cumple su esquema: ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); return 0; }
        const to = this.recipients(scope);
        if (to.length) { const bytes = encodeFeatureMessage(e.index, e.fields, v.value); for (const p of to) this.host.send(p, bytes); }
        this.stats.events++;
        return to.length + (typeof scope === "object" && "only" in scope && scope.silent === true ? 0 : this.tell(`${id}.${event}`, v.value));
      },
      state: {
        get: (key) => table.get(key)?.value,
        keys: () => [...table.keys()],
        set: (key, value, opts) => {
          if (!stateSchema || !f.state) { log("state.set: la función no declara state"); return false; }
          if (opts?.at && !f.state.card) { log(`state.set('${key}', …, { at }): algo que se pone en el mundo necesita su ficha: declara state.card (rol, nombre…) ${HOW}`); return false; }
          if (key.length === 0 || new TextEncoder().encode(key).length > STATE_KEY_BYTES) { log(`state.set: la clave debe tener 1-${STATE_KEY_BYTES} bytes`); return false; }
          const v = validate(stateSchema, value);
          if (!v.ok) { log(`state.set('${key}') no cumple su esquema: ${v.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); return false; }
          const before = table.get(key);
          const bytes = encodeState(pos, key, f.state.fields, v.value);
          const caja = cajaSolida(v.value);
          table.set(key, { value: v.value, at: opts?.at, bytes, caja }); this.stateVersion++;
          if ((before?.caja ?? null) !== caja) this.solidsVersion++; // E6: the boxes changed
          if (persist) save(opts?.at ? { op: "s", key, value: v.value, at: opts.at } : { op: "s", key, value: v.value });
          if (opts?.at && index) { // J9: only who is near
            if (before && !before.at) for (const pl of this.host.players()) this.knows(pl, id).add(key); // it was global: everyone had it, the far ones must forget it
            index.put(key, opts.at); this.pushThing(id, key, bytes); return true;
          }
          if (before?.at) { index?.remove(key); for (const m of this.known.values()) m.get(id)?.delete(key); }
          for (const p of this.host.players()) this.host.send(p, bytes);
          return true;
        },
        delete: (key) => {
          const before = table.get(key);
          if (!table.delete(key)) return;
          this.stateVersion++;
          if (before?.caja != null) this.solidsVersion++; // E6: a solid went away
          if (persist) save({ op: "sd", key });
          const bytes = encodeState(pos, key, null);
          if (before?.at) { // J9: only those who had it
            index?.remove(key);
            for (const [p, m] of this.known) if (m.get(id)?.delete(key)) this.host.send(p, bytes);
            return;
          }
          for (const p of this.host.players()) this.host.send(p, bytes);
        },
      },
      store: {
        get: (key) => box.get(key),
        keys: () => [...box.keys()],
        set: (key, value) => {
          if (!f.store) { log("store.set: declara store: { describe } en la función para guardar datos"); return false; }
          if (!keyOk(key, "store.set")) return false;
          let json: string | undefined;
          try { json = JSON.stringify(value); } catch { json = undefined; }
          if (json === undefined || new TextEncoder().encode(json).length > STORE_VALUE_MAX) { log(`store.set('${key}'): el valor debe ser JSON de como mucho ${STORE_VALUE_MAX} bytes`); return false; }
          if (!box.has(key) && box.size >= STORE_KEYS_MAX) { log(`store.set('${key}'): el almacén ya tiene ${STORE_KEYS_MAX} claves; borra alguna`); return false; }
          const clean = JSON.parse(json);
          box.set(key, clean); save({ op: "k", key, value: clean });
          return true;
        },
        delete: (key) => { if (box.delete(key)) save({ op: "kd", key }); },
        purge: () => { storage?.purgar?.(id); },
      },
      route: (method, path, fn) => {
        const clean = "/" + path.split("/").filter(Boolean).join("/");
        if (RESERVED_PATHS.includes(clean) || clean === "/a" || clean.startsWith("/a/")) { log(`route: ${clean} es del motor (/a/ son los ficheros por su sha256)`); return; }
        const parts = clean.split("/").slice(1);
        if (this.routeList.some((r) => r.method === method && r.parts.join("/") === parts.join("/"))) { log(`route: ${method} ${clean} ya existe`); return; }
        this.routeList.push({ method, parts, feature: id, fn });
      },
      onJoin: (fn) => { this.hooks.join.push([id, fn]); },
      onIdentify: (fn) => { this.hooks.identify.push([id, fn]); },
      onAdoptar: (fn) => { this.hooks.adoptar.set(id, fn); },
      who: (e) => this.host.who?.(e) ?? null,
      estadoDe: (feature) => ({ keys: () => [...(this.shared.get(feature)?.keys() ?? [])], get: (key) => this.shared.get(feature)?.get(key)?.value }),
      onLeave: (fn) => { this.hooks.leave.push([id, fn]); },
      onTick: (fn) => { this.hooks.tick.push([id, fn, this.coste(id, "tick")]); },
      onVuelta: (fn) => { this.hooks.vuelta.push([id, fn, this.coste(id, "vuelta")]); },
      volverASeguro: (e) => { try { return this.host.volverASeguro?.(e) ?? false; } catch (x) { log(`volverASeguro: ${String((x as Error)?.message ?? x)}`); return false; } },
      players: () => this.host.players().slice(), // E6: a piece still gets its own array (the host's may be a shared, frozen view)
      position: (e) => this.host.position(e),
      tick: () => this.host.tick(),
      sign: (text) => this.host.sign?.(text) ?? "",
      recibo: (d) => { try { return this.host.recibo?.(d) ?? ""; } catch (e) { log(`recibo: ${String((e as Error)?.message ?? e)}`); return ""; } },
      verificarRecibo: (token) => { try { return this.host.verificarRecibo?.(token) ?? { ok: false, motivo: "este mundo no comprueba recibos" }; } catch { return { ok: false, motivo: "no se pudo comprobar" }; } },
      emisor: () => this.host.emisor?.() ?? "",
      teletransportar: (e, cerca, o) => { try { return this.host.teletransportar?.(e, cerca, o) ?? null; } catch (x) { log(`teletransportar: ${String((x as Error)?.message ?? x)}`); return null; } },
      rayo: (e, dir, max) => this.rayo(e, dir, max),
      ordenar: (e, orden) => { try { return this.host.ordenar?.(e, orden) ?? false; } catch (x) { log(`ordenar: ${String((x as Error)?.message ?? x)}`); return false; } },
      leyendoNormas: (e) => { try { return this.host.leyendoNormas?.(e) ?? false; } catch { return false; } },
      hecho: (tipo, datos) => { try { this.host.hecho?.(tipo, datos); } catch { /* the book never breaks a feature */ } },
      sentado: (e) => { try { return this.host.sentado?.(e) ?? false; } catch { return false; } },
      enSuelo: (e) => { try { return this.host.enSuelo?.(e) ?? true; } catch { return true; } },
      vozBurbujas: (v) => { try { this.host.vozBurbujas?.(v); } catch (x) { log(`vozBurbujas: ${String((x as Error)?.message ?? x)}`); } },
      overlapSphere: (x, y, z, radio) => this.overlapSphere(x, y, z, radio),
      zona: (forma) => { const zid = `z${++this.zonaSeq}`; this.zonas.set(zid, { ...forma }); this.zonaDentro.set(zid, new Set()); return zid; },
      zonaQuitar: (zid) => { this.zonas.delete(zid); this.zonaDentro.delete(zid); },
      onZona: (fn) => { this.hooks.zona.push([id, fn]); },
      puede: (e, accion) => { try { return this.host.puede?.(e, accion) ?? false; } catch { return false; } },
      activo: (sha256, ext = "glb") => { try { return /^[0-9a-f]{64}$/.test(sha256) && (this.host.activo?.(sha256, ext) ?? false); } catch { return false; } },
      avatarPropio: (sha256, ext = "vrm") => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.avatarPropio?.(sha256, ext) ?? null : null; } catch (x) { log(`avatarPropio: ${String((x as Error)?.message ?? x)}`); return "no se pudo comprobar la licencia de ese avatar"; } },
      medidas: (sha256, ext) => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.medidas?.(sha256, ext) ?? null : null; } catch { return null; } },
      trazoPuntos: (sha256) => { try { return /^[0-9a-f]{64}$/.test(sha256) ? this.host.trazoPuntos?.(sha256) ?? null : null; } catch { return null; } },
      listen: (feature, event, fn) => {
        if (!this.entries.some((x) => x.feature === feature && x.kind === "event" && x.name === event)) log(`listen('${feature}', '${event}'): este servidor no tiene ese evento (¿falta la función '${feature}'?); no oirás nada`);
        const k = `${feature}.${event}`;
        this.listeners.set(k, [...(this.listeners.get(k) ?? []), { feature: id, fn }]);
      },
      visible: (e) => this.host.visible?.(e) ?? [],
      aventura: (carpeta) => {
        if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(carpeta)) { log(`aventura('${carpeta}'): una carpeta en minúsculas, sin barras`); return []; }
        try { return this.host.aventura?.(carpeta) ?? []; } catch (e) { log(`aventura('${carpeta}'): ${String((e as Error)?.message ?? e)}`); return []; }
      },
      within: (e, key) => {
        const s = table.get(key), me = this.host.position(e), c = f.state?.card, it = c?.interact;
        if (!s || !me || !it || tarjetaOculta(c, s.value)) return false;
        // a thing everybody knows (set without `at`) has its place in the card's own fields
        const at = s.at ?? (c.at ? { x: Number(s.value[c.at[0]]), z: Number(s.value[c.at[1]]) } : null);
        if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z)) return false;
        const r = (typeof it.radius === "number" ? it.radius : Number(s.value[it.radius])) + INTERACT_SLACK_M;
        return (at.x - me.x) ** 2 + (at.z - me.z) ** 2 <= r * r && alAlcanceEnAltura(me.y, s.value.y);
      },
      log,
    };
    if (f.store) this.almacenes.set(id, api.store);
    return api;
  }

  /** J3: run the server-side listeners of one feature's event (in the order they listened). Returns how many said
   * they handled it. A listener that throws is logged once; chains deeper than LISTEN_DEPTH are cut. */
  private tell(key: string, msg: Msg): number {
    const ls = this.listeners.get(key);
    if (!ls) return 0;
    if (this.depth >= LISTEN_DEPTH) { this.host.log(`[funciones] '${key}': más de ${LISTEN_DEPTH} eventos encadenados; corto aquí`); return 0; }
    const copy = Object.freeze({ ...msg });
    let handled = 0;
    this.depth++;
    try { for (const l of ls) { try { if (l.fn(copy) === true) handled++; } catch (e) { this.fail(l.feature, `en listen('${key}')`, e); } } }
    finally { this.depth--; }
    return handled;
  }

  /** Someone joined: send what the server runs and the current shared state, then tell the features. */
  /** Which feature a message of ours belongs to (FEATURE: its intent/event; STATE: its table), or null for anything else / unknown.
   * The instance uses it to keep a «visita de enlace» (net/enlace.ts) to the features it may talk to. */
  funcionDe(bytes: Uint8Array): string | null {
    if (bytes[0] === MSG.FEATURE) return this.entries[featureIndex(bytes)]?.feature ?? null;
    if (bytes[0] === MSG.STATE) return this.catalog.features[featureIndex(bytes)]?.id ?? null;
    return null;
  }

  /** `solo`: a visit that may talk to those features only (net/enlace.ts): the others' join hooks do not run for it. */
  join(entity: number, solo?: readonly string[]): void {
    if (!this.active) return;
    this.host.send(entity, this.catalogBytes);
    const me = this.host.position(entity);
    this.catalog.features.forEach((cf, pos) => {
      const table = this.shared.get(cf.id);
      if (!table || !cf.state) return;
      for (const [key, s] of table) if (!s.at) this.host.send(entity, (s.bytes ??= encodeState(pos, key, cf.state.fields, s.value))); // global state: everyone (encoded once)
      const n = this.near.get(cf.id);
      if (n && me) { // J9: things in the world, only the near ones
        const r2 = n.index.radius ** 2, mine = this.knows(entity, cf.id);
        for (const key of n.index.around(me.x, me.z)) {
          const s = table.get(key);
          if (s?.at && (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 <= r2) { this.host.send(entity, encodeState(pos, key, cf.state.fields, s.value)); mine.add(key); }
        }
      }
    });
    for (const [id, fn] of this.hooks.join) { if (solo && !solo.includes(id)) continue; try { fn(entity); } catch (e) { this.fail(id, "en onJoin", e); } }
  }

  /** I1: the instance bound a guest identity to this entity. */
  identify(entity: number, solo?: readonly string[]): void {
    const w = this.host.who?.(entity);
    if (!this.active || !w) return;
    for (const [id, fn] of this.hooks.identify) { if (solo && !solo.includes(id)) continue; try { fn(entity, w); } catch (e) { this.fail(id, "en onIdentify", e); } }
  }

  /** identidad/i1: the first numinia.com pass of someone who was a guest here: what every feature's store kept under the
   * guest id now hangs from the pass's `sub` (the generic move, or the feature's own onAdoptar). Done once: afterwards
   * nothing is under the guest id, so the same pass again moves nothing. Returns how many keys the generic move touched. */
  adoptar(invitado: string, sub: string): number {
    let n = 0;
    if (!this.active || !invitado || !sub || invitado === sub) return 0;
    for (const [id, store] of this.almacenes) {
      const propio = this.hooks.adoptar.get(id);
      try { if (propio) propio(invitado, sub); else n += adoptarClaves(store, invitado, sub); } catch (e) { this.fail(id, "en onAdoptar", e); }
    }
    if (n) this.host.log(`[identidad] ${invitado} pasa a ser ${sub}: ${n} claves movidas`);
    return n;
  }

  leave(entity: number, solo?: readonly string[]): void {
    for (const [id, fn] of this.hooks.leave) { if (solo && !solo.includes(id)) continue; try { fn(entity); } catch (e) { this.fail(id, "en onLeave", e); } }
    this.buckets.delete(entity); this.waiting.delete(entity); this.known.delete(entity); this.rayoBuckets.delete(entity);
  }

  /** A FEATURE message from a player. Returns false if it is malformed (the caller counts it). */
  receive(from: number, bytes: Uint8Array): boolean {
    const e = this.entries[featureIndex(bytes)];
    if (!e || e.kind !== "intent") { this.stats.bad++; return false; }
    const raw = decodeFeatureMessage(bytes, e.fields);
    const v = raw ? validate(e.schema, raw) : null;
    if (!v || !v.ok) { this.stats.bad++; return false; }
    this.stats.received++;
    // rate limit per player and intent: a bucket of `burst` tokens refilled at `perSecond`
    const rate = e.rate ?? DEFAULT_RATE, now = this.host.tick();
    let mine = this.buckets.get(from);
    if (!mine) this.buckets.set(from, (mine = new Map()));
    let b = mine.get(e.index);
    if (!b) mine.set(e.index, (b = { tokens: rate.burst, tick: now }));
    b.tokens = Math.min(rate.burst, b.tokens + ((now - b.tick) * rate.perSecond) / TICK_HZ); b.tick = now;
    const queued = this.waiting.get(from) ?? 0;
    if (b.tokens < 1 || queued >= QUEUE_PER_PLAYER) { this.stats.dropped++; return true; }
    b.tokens -= 1;
    this.waiting.set(from, queued + 1);
    this.queue.push({ from, entry: e, msg: v.value });
    return true;
  }

  /** Called once per tick by the instance, after the simulation step: intents in arrival order, then tick hooks. */
  tick(): void {
    if (!this.active) return;
    for (const c of this.costes) c.ms = 0; // B2: each slot says what THIS tick cost (performance.now() around each hook)
    const q = this.queue; this.queue = []; this.waiting.clear();
    for (const it of q) {
      const h = this.handlers.get(it.entry.index);
      if (!h) continue;
      const a = performance.now();
      try { h.fn(it.from, it.msg); } catch (e) { h.coste.errores++; this.fail(h.feature, `en on('${it.entry.name}')`, e); }
      h.coste.ms += performance.now() - a;
    }
    const t = this.host.tick();
    if (this.hooks.vuelta.length) for (const v of this.host.vueltas?.() ?? []) for (const [id, fn, c] of this.hooks.vuelta) { const a = performance.now(); try { fn(v); } catch (e) { c.errores++; this.fail(id, "en onVuelta", e); } c.ms += performance.now() - a; } // D-045
    this.tickZonas(); // M6 h13
    for (const [id, fn, c] of this.hooks.tick) { const a = performance.now(); try { fn(t); } catch (e) { c.errores++; this.fail(id, "en onTick", e); } c.ms += performance.now() - a; }
    this.refreshNear(t % STATE_REFRESH_TICKS); // a tenth of the players each tick: each one every 0.5 s, no spike
  }

  private knows(player: number, feature: string): Set<string> {
    let m = this.known.get(player);
    if (!m) this.known.set(player, (m = new Map()));
    let s = m.get(feature);
    if (!s) m.set(feature, (s = new Set()));
    return s;
  }

  /** J9: a thing was set at a place: send it to who is near (or already had it, up to the forget distance); tell who moved out of reach to forget it. */
  private pushThing(feature: string, key: string, bytes: Uint8Array): void {
    const n = this.near.get(feature)!, s = n.table.get(key)!, r2 = n.index.radius ** 2, f2 = (n.index.radius * FORGET_FACTOR) ** 2;
    for (const p of this.host.players()) {
      const me = this.host.position(p);
      if (!me || !s.at) continue;
      const d2 = (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2, mine = this.knows(p, feature);
      if (d2 <= r2 || (mine.has(key) && d2 <= f2)) { this.host.send(p, bytes); mine.add(key); }
      else if (mine.delete(key)) this.host.send(p, encodeState(n.pos, key, null));
    }
  }

  /** J9: people moved; each gets the things that came near and forgets the far ones. `slice` = only the players
   * whose position in the list is slice modulo STATE_REFRESH_TICKS (the instance passes tick % 10); none = all. */
  refreshNear(slice?: number): number {
    let sent = 0;
    for (const [id, n] of this.near) {
      if (n.index.size === 0) continue;
      const a = performance.now();
      const r2 = n.index.radius ** 2, f2 = (n.index.radius * FORGET_FACTOR) ** 2;
      const players = this.host.players();
      for (let i = 0; i < players.length; i++) {
        if (slice !== undefined && i % STATE_REFRESH_TICKS !== slice) continue;
        const p = players[i], me = this.host.position(p);
        if (!me) continue;
        const mine = this.knows(p, id);
        for (const key of mine) {
          const s = n.table.get(key);
          if (!s?.at) { mine.delete(key); continue; }
          if ((s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 > f2) { mine.delete(key); this.host.send(p, encodeState(n.pos, key, null)); sent++; }
        }
        for (const key of n.index.around(me.x, me.z)) {
          if (mine.has(key)) continue;
          const s = n.table.get(key)!;
          if (s.at && (s.at.x - me.x) ** 2 + (s.at.z - me.z) ** 2 <= r2) { mine.add(key); this.host.send(p, encodeState(n.pos, key, n.fields, s.value)); sent++; }
        }
      }
      n.coste.ms += performance.now() - a;
    }
    return sent;
  }

  /** HTTP for the features' routes; null when no route matches. */
  http(method: string, path: string, query: Record<string, string>, body: string): HttpReply | null {
    if (method !== "GET" && method !== "POST") return null;
    const parts = path.split("/").filter(Boolean);
    for (const r of this.routeList) {
      if (r.method !== method || r.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      for (let i = 0; i < parts.length && ok; i++) {
        if (r.parts[i].startsWith(":")) { try { params[r.parts[i].slice(1)] = decodeURIComponent(parts[i]); } catch { ok = false; } }
        else ok = r.parts[i] === parts[i];
      }
      if (!ok) continue;
      try { return r.fn({ method, path, params, query, body }); }
      catch (e) { this.fail(r.feature, `en la ruta ${method} /${r.parts.join("/")}`, e); return { status: 500, type: "json", body: { error: `la función '${r.feature}' falló; el resto sigue` } }; }
    }
    return null;
  }

  routes(): string[] { return this.routeList.map((r) => `${r.method} /${r.parts.join("/")} (${r.feature})`); }
}

// ---------- client side (no DOM: runs in Node tests and in the browser) ----------
export type ViewHooks = {
  label(entity: number, text: string, ms: number): void;
  bounce(entity: number, ms: number): void;
  /** A column of light with a text at a world point (metres) for `ms`. Optional: a view that cannot draw it just skips it. */
  beacon?(x: number, z: number, text: string, ms: number): void;
  /** V1: an event as a person hears and reads it (the page puts it in an aria-live region; V3 speaks it). */
  announce?(a: Announcement): void;
  /** N2: the current value of a setting this feature declared (`<feature>.<id>`, e.g. "despertar.columna"); undefined
   * when the page has no settings menu. Read it when you need it (pull); the person may change it at any time. */
  ajuste?(id: string): string | number | boolean | undefined;
  /** H1: put a thing in the world (a model by its sha256, placed in metres and degrees), move it, or take it away
   * (`null`). The page decides where the file comes from (today `/a/<sha256>.glb` on the instance's server). */
  place?(key: string, o: PlacedObject | null): void;
  /** H1: where this player is now (metres), so a feature can put things in front of them. */
  here?(): { x: number; y: number; z: number } | null;
  /** mundo-hermes: a flat black-and-white shape made by code at a world point — a clock, a cube, a slab or a zone's floor — in a state (off / starting / on / fail); `null` takes it away. */
  forma?(key: string, f: { forma: "reloj" | "cubo" | "losa" | "suelo" | "perfil" | "uso" | "estante" | "tableta" | "tablero" | "proyecto" | "guia"; x: number; z: number; estado: "off" | "starting" | "on" | "fail"; rumbo?: number; mano?: number; ancho?: number; fondo?: number; discontinuo?: boolean; luces?: boolean[]; nivel?: number; columnas?: { n: number; top: string[] }[] } | null): void;
  /** mundo-hermes M6: move a flat shape that is already there (the guide walks) without rebuilding it. */
  moverForma?(key: string, x: number, z: number, rumbo: number): void;
  /** A blow's number rising from a point of the world and fading (floating combat text); `grande` = a critical, `quieto` = «reduce motion» (it does not rise). Optional: a view that cannot draw it skips it. */
  numero?(p: { x: number; y: number; z: number; texto: string; color?: string; grande?: boolean; quieto?: boolean }): void;
  /** J3: the name over an avatar (null takes it away). The page decides from how far it is drawn. */
  nameTag?(entity: number, text: string | null): void;
  /** J3: a speech bubble over an avatar for `ms` (several lines; the latest replaces the one before). */
  bubble?(entity: number, text: string, ms: number): void;
  /** J5: a name that stays over a thing (a person you can talk to), facing whoever looks; `null` takes it away. U14 (4),
   * optional: `sub` = a second, smaller line under the name (a person's trade); `mark` = «!» (something for you now) or
   * «✓» (done) above it. The page redraws a label only when its text or mark changes. */
  tag?(key: string, t: { text: string; x: number; y: number; z: number; sub?: string; mark?: "!" | "?" | "✓" | ""; plano?: boolean; tope?: number; siempre?: boolean } | null): void;
  /** P4: an evidence marker over a thing — a yellow plate with a black number (1–16) that always faces whoever looks, drawn on this
   * page only, from (x, y, z) up (its tip points at that spot); `null` takes it away. Same number = only moved. */
  marcador?(key: string, t: { n: number; x: number; y: number; z: number } | null): void;
  /** H4: the zone's environment (sky, sun, fog, wind, ground, tone) by field name — features/entorno; render/entorno.ts reads it. */
  entorno?(valores: Msg): void;
  /** N4: the world's low-poly nature (relief, trees, grass) by field name — features/naturaleza; render/naturaleza/naturaleza.ts builds it. */
  naturaleza?(valores: Msg): void;
  /** H2: the world's espacio base (luminous line mesh, empty night) by field name — features/espaciobase; render/espacio-base/espacio-base.ts draws it. */
  espacioBase?(valores: Msg): void;
  /** H4/H8: an element of the world (water, fire, smoke, dust) by key, or `null` to take it away — features/elementos. */
  elemento?(key: string, valores: Msg | null): void;
  /** N18: what a person wears — a model by its sha256 in a hand or on the head (features/bienes) — or `null` to take it off. */
  lleva?(entity: number, p: { model: string; donde: "mano" | "cabeza"; nombre?: string } | null, ranura?: "arma"): void;
  /* t_31e1f7ea: `ranura: "arma"` = the weapon of the inventory, in the right hand; it does not replace a good worn in the hand (features/bienes), that one is not drawn while a weapon is held. */
  /** D-045: the page goes dark at once and comes back to the world over `ms` (the server put this person somewhere else). */
  fundido?(ms: number): void;
  /** J7b: play a move on an avatar (its clips by name, how it ends), or stop it (`null`). Returns false when this view
   * cannot play it there (no VRM for that avatar): the feature then shows a label instead. */
  movimiento?(entity: number, m: MovimientoVista | null): boolean;
  /** Ask for these moves' clips ahead (the page fetches a clip only when someone first plays it): a feature that is about to play a move often calls this once. */
  precargarMovimientos?(clips: readonly string[]): void;
  /** asiento: make a standing avatar face `rumbo` (radians, atan2(dx, dz)); `undefined` = walk-driven again. */
  orientar?(entity: number, rumbo: number | undefined): void;
  /** S6: play a house sound the SERVER chose (features/sonido): its catalogue id, the seed every page shares (same
   * variant, same pitch, same instant), where it is in metres (`null` = in the head: no panner, the interface and the
   * notices) and the text whoever does not hear reads. Returns false when this view cannot play it (no Web Audio, the
   * table has not arrived, an id it does not know): the feature then only records it. */
  sonido?(s: { id: string; semilla: number; donde: { x: number; y: number; z: number } | null; texto: string }): boolean;
  /** Y25: true while «reduce motion» is on (the engine setting `accesibilidad.menosMovimiento`; its default follows the system's
   * prefers-reduced-motion and the person may force it). Pull it when you are about to shake, flash or pause something: with it on,
   * skip that, and keep the text and the sound. A view without a settings menu says nothing (undefined = motion allowed). */
  movimientoReducido?(): boolean;
  /** Y25: hold the picture still for this many frames (the page clamps it to 2-5 and ignores it in VR/AR). Presentation only:
   * the 20 Hz ticks, the network and the simulation go on. */
  pausa?(fotogramas: number): void;
};
/** J7b: a move as the view plays it (features/gestos/movimientos.ts has the list). */
export type MovimientoVista = { id: string; clips: readonly string[]; modo: "una" | "bucle" | "quedarse"; hastaS: number; viva: boolean; apoya?: boolean; sujeto?: boolean /* held by its owner (a seat): walking does not end it */ };
/** H1: a thing in the world as the page draws it. Rotation in degrees, applied yaw (ry), then pitch (rx), then roll (rz). */
export type PlacedObject = { model: string; x: number; y: number; z: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; animate: boolean;
  /** U10 (optional): what it is (modelo = a .glb; imagen, video: a plane; sonido: a sphere of sound, radius = sx), the file's
   * extension, hidden while playing (a sphere), and volume 0-1. Without them: a .glb model. */
  kind?: "modelo" | "imagen" | "video" | "sonido" | "trazo"; ext?: string; hidden?: boolean; volume?: number;
  /** U11 (optional): who hears it (burbuja: inside the bubble; zona, todos: everyone, at the same volume) and a video's bubble radius (m). */
  reach?: "burbuja" | "zona" | "todos"; radius?: number; bus?: "musica" | "efectos" | "ambiente";
  /** N22 (optional): part of the room (pinned or backdrop: the hall you stand in), downloaded before anything else. */
  sala?: boolean;
  /** t_e41c0a12: pinned (fijado) — the renderer may merge it with the other pinned things by material. */
  fijo?: boolean;
  /** P2 (optional): a person who lives — see `Vida`. Local to this page; nothing is sent. */
  vida?: Vida;
  /** Optional: it turns by itself, `vpm` turns a minute around its own axis `eje` (the page does it frame by frame; nothing is sent). */
  gira?: { eje: "x" | "y" | "z"; vpm: number } };
/** P2: how a placed person is alive on this page (the render does the frames; the feature only says what it wants). `id` seeds its
 * own phase (never in sync with the next); `reposo`: breathes and shifts its weight (or plays the model's idle clip); `mira`: turns its
 * body toward you when you are within this many metres (0 = never; the yaw it was placed with is where it goes back to); `atiende`:
 * keeps facing you whatever the distance (a conversation is open); `camina`: if this placement moves it a short way (≤ 10 m), it walks
 * there at ≤ 1.4 m/s instead of popping. `andando` (P16, a person on a round): the page places her again every frame she moves, so the render does
 * not walk her itself or snap her yaw on each placement; `true` while she walks (the walking clip and the turn toward where she goes), `false`
 * while she stands. Absent = as before. */
export type Vida = { id: string; reposo: boolean; mira: number; atiende?: boolean; camina?: boolean; andando?: boolean };
export const NO_VIEW: ViewHooks = { label() {}, bounce() {} };
/** An event as a person hears and reads it (V1). `at` in metres; `who` = the entity it is about. */
export type Announcement = { feature: string; event: string; text: string; sound: Sound; importance: Importance; at?: { x: number; z: number }; who?: number;
  /** The English of `text` when the source text is Spanish (avisos-en.ts), filled in. Not enumerable: the log and the tests see only the source. */ readonly en?: string };
/** A thing in the world as a screen reader or an agent reads it (V1). */
export type CardView = { feature: string; key: string; role: Role; name: string; description?: string; importance: Importance; actions: string[]; at?: { x: number; z: number };
  /** P4b: the description in English when the card declares it (`Card.en`). Not enumerable: a card compared or serialised is what it always was; a page in English reads `c.en?.description ?? c.description`. */
  readonly en?: { description?: string } };
/** J4: a thing in reach as the page offers it: «E: <prompt>»; `use(feature, key)` sends its intent.
 * `hold` (seconds, J4 mantener-pulsado): undefined/0 = fires at once; otherwise the page must hold the key/button/
 * trigger that long (showing a progress ring) before it sends the intent.
 * `at` (P15): where the thing is for THIS player (metres; `y` only when its state has a numeric `y`), so the page can pick the one
 * the player looks at (apps/plaza/interactuar-mirada.ts) and mark it in the world;
 * `role` = its card's role (a person is circled at the chest, a thing near its base). */
export type Reachable = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; hold?: number; at?: { x: number; z: number; y?: number }; role?: Role };
/** Fill `{field}` holes with the values (`{key}` = the state key). Unknown holes stay as they are. */
export const fillTemplate = (t: string, values: Record<string, unknown>): string => t.replace(/\{([a-zA-Z0-9]+)\}/g, (all, k) => (values[k] === undefined ? all : String(values[k])));
/** `disponible`: asked by the page when the state changes; false = the button is not shown (the `hidden` attribute), because the action is not possible now. None = always shown. */
export type Action = { feature: string; id: string; label: string; key?: string; describe?: string; run: () => void; disponible?: () => boolean };
export type ClientApi = {
  readonly id: string;
  on(event: string, fn: (msg: Msg) => void): void;
  /** Ask the server. Refused (with the reason) before the catalog arrives or if the server lacks it. */
  send(intent: string, msg: Msg): { ok: true } | { ok: false; why: string };
  state: { get(key: string): Msg | undefined; keys(): string[]; onChange(fn: (key: string, value: Msg | undefined) => void): void };
  /** funciones/f2: read-only look at the shared state ANOTHER feature's server part published (what this page was told), and a way to hear it change.
   * For a piece that follows a world switch (dardos and pesca hide when `funciones` says they are off). A feature the server lacks reads as empty. */
  estadoDe(feature: string): { get(key: string): Msg | undefined; keys(): string[]; onChange(fn: (key: string, value: Msg | undefined) => void): void };
  /** Something the player can do: a key on desktop, a button on touch screens (the page draws it). */
  action(a: Omit<Action, "feature">): void;
  self(): number;
  readonly view: ViewHooks;
  /** P2: where THIS player finds one of your state's entries (a person who stands elsewhere for them): `reachable()`, `cards()` and the
   * map use it instead of the entry's own x, z (and y, when given) until you pass `null`. The state itself is shared and stays as it was. */
  lugar(key: string, p: { x: number; z: number; y?: number } | null): void;
};
export type ClientPart = { feature: Feature; side: "client"; setup: (api: ClientApi) => void };
export const clientPart = (feature: Feature, setup: (api: ClientApi) => void): ClientPart => ({ feature, side: "client", setup });
export type ClientHost = { send(bytes: Uint8Array): void; self(): number; view?: ViewHooks };

export class ClientRuntime {
  catalog: Catalog | null = null;
  readonly log: { feature: string; event: string; msg: Msg }[] = []; // last 32 events: for checks and agents
  readonly announcements: Announcement[] = [];                         // last 32, as a person hears them (V1)
  readonly warnings: string[] = [];
  readonly stats = { events: 0, bad: 0, sent: 0, refused: 0, errors: 0 };
  private readonly host: ClientHost;
  private readonly local: Feature[] = [];
  private readonly listeners = new Map<string, ((msg: Msg) => void)[]>();          // "feature.event"
  private readonly changes = new Map<string, ((k: string, v: Msg | undefined) => void)[]>();
  private readonly mirror = new Map<string, Map<string, Msg>>();
  /** U10: grows on every shared-state change this page hears (the session rebuilds the solid boxes when it moves). */
  stateVersion = 0;
  /** U10: every shared-state entry of every feature, as [key, value] (keys prefixed by the feature id). */
  *allState(): Generator<[string, Msg]> { for (const [f, t] of this.mirror) for (const [k, v] of t) yield [`${f}:${k}`, v]; }
  private readonly acts: Action[] = [];
  private readonly lugares = new Map<string, { x: number; z: number; y?: number }>(); // P2: `<feature>:<key>` → where this player finds it
  private byIndex: CatalogEntry[] = [];
  private readonly taps: ((feature: string, event: string, msg: Msg) => void)[] = [];

  constructor(parts: readonly ClientPart[], host: ClientHost) {
    this.host = host;
    for (const p of parts) {
      const f = p.feature;
      if (f.issues.length) { this.warnings.push(`'${f.id}' no se carga: ${f.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`); continue; }
      this.local.push(f);
      this.mirror.set(f.id, new Map());
      try { p.setup(this.api(f)); } catch (e) { this.stats.errors++; this.warnings.push(`'${f.id}' falló al arrancar: ${String((e as Error)?.message ?? e)}`); }
    }
  }

  private api(f: Feature): ClientApi {
    const id = f.id, host = this.host;
    return {
      id,
      on: (event, fn) => {
        if (!f.events?.[event]) this.warnings.push(`'${id}': on('${event}') no está en events`);
        const k = `${id}.${event}`; this.listeners.set(k, [...(this.listeners.get(k) ?? []), fn]);
      },
      send: (intent, msg) => this.send(id, intent, msg),
      state: {
        get: (key) => this.mirror.get(id)?.get(key),
        keys: () => [...(this.mirror.get(id)?.keys() ?? [])],
        onChange: (fn) => { this.changes.set(id, [...(this.changes.get(id) ?? []), fn]); },
      },
      estadoDe: (otra) => ({
        get: (key) => this.mirror.get(otra)?.get(key),
        keys: () => [...(this.mirror.get(otra)?.keys() ?? [])],
        onChange: (fn) => { this.changes.set(otra, [...(this.changes.get(otra) ?? []), fn]); },
      }),
      action: (a) => { this.acts.push(Object.defineProperty(Object.defineProperties({} as Action, Object.getOwnPropertyDescriptors(a)), "feature", { value: id, enumerable: true, writable: true, configurable: true })); }, // descriptors, not a spread: a `get label()` stays live, so the bar re-reads it when the language changes
      self: () => host.self(),
      lugar: (key, p) => this.ponerLugar(id, key, p),
      get view() { return host.view ?? NO_VIEW; }, // read on each use: the page may attach its view later
    };
  }

  actions(): readonly Action[] { return this.acts; }

  private ponerLugar(feature: string, key: string, p: { x: number; z: number; y?: number } | null): void {
    const k = `${feature}:${key}`, antes = this.lugares.get(k);
    if (!p ? !antes : antes && antes.x === p.x && antes.z === p.z && antes.y === p.y) return;
    if (p) this.lugares.set(k, { x: p.x, z: p.z, ...(p.y === undefined ? {} : { y: p.y }) }); else this.lugares.delete(k);
    this.stateVersion++; // the map's cards are rebuilt
  }

  /** P4: hear every event of every feature the server runs, without a client part (agents read the catalog, not code). */
  tap(fn: (feature: string, event: string, msg: Msg) => void): void { this.taps.push(fn); }

  /** V1: every thing the features put in the world, as a screen reader or an agent reads it. */
  cards(): CardView[] {
    const out: CardView[] = [];
    for (const f of this.catalog?.features ?? []) {
      const c = f.state?.card;
      if (!c) continue;
      for (const [key, v] of this.mirror.get(f.id) ?? []) {
        if (tarjetaOculta(c, v)) continue; // hiddenWhen: not listed for screen readers nor agents
        const vals = { key, ...v };
        const name = fillTemplate(c.name, vals).trim();
        if (!name) continue; // H1: no name = decorative (like alt=""): not listed for screen readers nor agents
        const card: CardView = { feature: f.id, key, role: c.role, name, importance: c.importance ?? 1, actions: c.actions ?? [] };
        if (c.description) card.description = fillTemplate(c.description, vals);
        if (c.en?.description) Object.defineProperty(card, "en", { value: { description: fillTemplate(c.en.description, vals) }, enumerable: false });
        const L = this.lugares.size ? this.lugares.get(`${f.id}:${key}`) : undefined; // P2
        if (c.at) card.at = L ? { x: L.x, z: L.z } : { x: Number(v[c.at[0]]), z: Number(v[c.at[1]]) };
        out.push(card);
      }
    }
    return out;
  }

  /** The shared state of one feature as this page knows it (for the page, checks and agents). */
  stateOf(feature: string): ReadonlyMap<string, Msg> { return this.mirror.get(feature) ?? new Map(); }

  /** J4: the things a person at (x, z) can use right now (each within its interact radius), nearest first. With `y` (the
   * feet's height, metres), a thing whose state has a `y` counts only within ALCANCE_ALTURA_M of it (a floor above is out). */
  reachable(x: number, z: number, y?: number): Reachable[] {
    const out: Reachable[] = [];
    for (const f of this.catalog?.features ?? []) {
      const c = f.state?.card, it = c?.interact;
      if (!c || !it || !c.at) continue;
      for (const [key, v] of this.mirror.get(f.id) ?? []) {
        if (tarjetaOculta(c, v)) continue; // hiddenWhen: not offered
        const r = typeof it.radius === "number" ? it.radius : Number(v[it.radius]);
        const L = this.lugares.size ? this.lugares.get(`${f.id}:${key}`) : undefined; // P2: where THIS player finds it
        const ax = L ? L.x : Number(v[c.at[0]]), az = L ? L.z : Number(v[c.at[1]]), ay = L?.y ?? v.y;
        const d = Math.hypot(ax - x, az - z);
        if (!(r > 0 && d <= r) || (y !== undefined && !alAlcanceEnAltura(y, L?.y ?? v.y))) continue; // J4: a thing whose radius field is 0 is not offered (e.g. carried)
        const vals = { key, ...v };
        out.push({ feature: f.id, key, intent: it.intent, prompt: fillTemplate(it.prompt, vals), name: fillTemplate(c.name, vals).trim(), distance: d, role: c.role, ...(it.hold ? { hold: it.hold } : {}), at: { x: ax, z: az, ...(typeof ay === "number" && Number.isFinite(ay) ? { y: ay } : {}) } });
      }
    }
    return out.sort((a, b) => a.distance - b.distance);
  }

  /** J4: use a thing (talk, take, open): sends the intent its card declares, with its key. The server checks the reach. */
  use(feature: string, key: string): { ok: true } | { ok: false; why: string } {
    const it = this.catalog?.features.find((f) => f.id === feature)?.state?.card?.interact;
    if (!it) { this.stats.refused++; return { ok: false, why: `'${feature}' no tiene cosas que se usen de cerca` }; }
    return this.send(feature, it.intent, { [it.key]: key });
  }

  send(feature: string, intent: string, msg: Msg): { ok: true } | { ok: false; why: string } {
    const refuse = (why: string) => { this.stats.refused++; return { ok: false as const, why }; };
    if (!this.catalog) return refuse("todavía no hay catálogo del servidor");
    const e = this.byIndex.find((x) => x.feature === feature && x.kind === "intent" && x.name === intent);
    if (!e) return refuse(`el servidor no tiene '${feature}.${intent}'`);
    const v = validate(defineSchema(`${feature}.${intent}`, 1, e.fields), msg);
    if (!v.ok) return refuse(v.issues.map((i) => `${i.path}: ${i.message}`).join("; "));
    this.host.send(encodeFeatureMessage(e.index, e.fields, v.value));
    this.stats.sent++;
    return { ok: true };
  }

  /** U1R: the page joined the world AGAIN (a reconnection): what it mirrors is forgotten, each forgotten entry told to its feature as a deletion, because the
   * server is about to send the whole shared state afresh and anything that was taken away while the page was cut off must not stay. Events, listeners and the
   * catalog stay as they are (the new CATALOG replaces the catalog). */
  reiniciar(): void {
    const antes = [...this.mirror].map(([f, t]) => [f, [...t.keys()]] as const);
    this.mirror.clear(); this.stateVersion++;
    for (const [f, claves] of antes) for (const k of claves) for (const fn of this.changes.get(f) ?? []) { try { fn(k, undefined); } catch { this.stats.errors++; } }
  }

  /** CATALOG, FEATURE or STATE from the server. Returns false if it is not one of those. */
  receive(bytes: Uint8Array): boolean {
    const type = bytes[0];
    if (type === MSG.CATALOG) {
      const c = decodeCatalog(bytes);
      if (!c) { this.stats.bad++; return true; }
      this.catalog = c;
      this.byIndex = c.features.flatMap((f) => [...f.intents, ...f.events]).sort((a, b) => a.index - b.index);
      for (const f of this.local) {
        const s = c.features.find((x) => x.id === f.id);
        if (!s) this.warnings.push(`el servidor no tiene '${f.id}': sus acciones no harán nada`);
        else if (s.version !== f.version) this.warnings.push(`'${f.id}': aquí versión ${f.version}, en el servidor ${s.version}; leo con la del servidor`);
      }
      return true;
    }
    if (type === MSG.FEATURE) {
      const e = this.byIndex[featureIndex(bytes)];
      const msg = e && e.kind === "event" ? decodeFeatureMessage(bytes, e.fields) : null;
      if (!e || !msg) { this.stats.bad++; return true; }
      this.stats.events++;
      this.log.push({ feature: e.feature, event: e.name, msg }); if (this.log.length > 32) this.log.shift();
      const an = e.announce;
      if (an && an !== "silent") {
        const a: Announcement = { feature: e.feature, event: e.name, text: fillTemplate(an.text, msg), sound: an.sound, importance: an.importance ?? 1 };
        if (an.at) a.at = { x: Number(msg[an.at[0]]), z: Number(msg[an.at[1]]) };
        if (an.who) a.who = Number(msg[an.who]);
        const ingles = AVISOS_EN[`${e.feature}.${e.name}`]; if (ingles) Object.defineProperty(a, "en", { value: fillTemplate(ingles, msg), enumerable: false });
        this.announcements.push(a); if (this.announcements.length > 32) this.announcements.shift();
        try { this.host.view?.announce?.(a); } catch { this.stats.errors++; }
      }
      for (const fn of this.listeners.get(`${e.feature}.${e.name}`) ?? []) { try { fn(msg); } catch { this.stats.errors++; } }
      for (const fn of this.taps) { try { fn(e.feature, e.name, msg); } catch { this.stats.errors++; } }
      return true;
    }
    if (type === MSG.STATE) {
      const c = this.catalog;
      const s = c ? decodeState(bytes, (pos) => c.features[pos]?.state?.fields ?? null) : null;
      const f = s && c ? c.features[s.pos] : undefined;
      if (!s || !f) { this.stats.bad++; return true; }
      let table = this.mirror.get(f.id);
      if (!table) this.mirror.set(f.id, (table = new Map()));
      if (s.value) table.set(s.key, s.value); else table.delete(s.key);
      this.stateVersion++;
      for (const fn of this.changes.get(f.id) ?? []) { try { fn(s.key, s.value ?? undefined); } catch { this.stats.errors++; } }
      return true;
    }
    return false;
  }
}

/** Escape text for an HTML reply (features that answer a QR with a small page). */
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export type { PuenteNormas, EnlaceFunciones, ParteConEnlace, EstadoFuncion, CambioFuncion } from "./enlace-funciones.ts"; // funciones/f1
export { conEnlace } from "./enlace-funciones.ts";
export type { AjustesMundo, AjustesMundoVivo, CambioAjustes, EnlaceFicha, ParteConFicha } from "./enlace-ficha.ts"; // ficha-mundo (H7)
export { conFicha } from "./enlace-ficha.ts";
