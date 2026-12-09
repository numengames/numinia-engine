// plantilla-qa-range: writes the QA Range template (plantillas/qa-range: aventura/, entorno/, datos/) from code.
// Every model is made here (own work, CC0) and written as a .glb named by its sha256. Deterministic: no clock, no random,
// so running it twice gives the same bytes and `git diff` shows only what a change to this file meant.
// Zones around the entry point (0, 0); north is -z:
//   west       movement course: stairs (10/18/25/35 cm risers), ramps (15/25/35/45 deg), ledges (0.5-3 m), gaps (1-5 m),
//              low ceilings (1.4-2.3 m)
//   north-west parkour circuit: rising pillars, a beam, a running gap, a wall for the double jump, small pillars, a long
//              gap, and stairs back down to the start
//   north      colour wall: 24 colour patches and an 11-step grey ramp
//   east       materials: plastic and metal spheres from mirror to matte, a glowing cube, a glass pane, three lanterns
//   south      contrast floors: black to white and five colours, with library figures standing on some
//   far east   distance posts every 10 m up to 100 m
// Run from the repository root: node tools/plantilla-qa-range.mjs
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, cpSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const motor = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(motor, "plantillas/qa-range");

const sha = (b) => createHash("sha256").update(b).digest("hex");

// ---------- geometry: a mesh builder with position, normal, vertex colour ----------
function malla() {
  const pos = [], nor = [], col = [], idx = [];
  const quad = (a, b, c, d, n, rgb) => { // a b c d counter-clockwise seen from the side the normal points to
    const base = pos.length / 3;
    for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); col.push(...rgb); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const tri = (a, b, c, n, rgb) => {
    const base = pos.length / 3;
    for (const p of [a, b, c]) { pos.push(...p); nor.push(...n); col.push(...rgb); }
    idx.push(base, base + 1, base + 2);
  };
  const caja = (x0, y0, z0, x1, y1, z1, rgb) => {
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], rgb);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], rgb);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], rgb);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], rgb);
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], rgb);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], rgb);
  };
  // a ramp going up toward -z: from (z0, y=0) to (z0 - run, y=h), x0..x1 wide
  const rampa = (x0, x1, z0, run, h, rgb) => {
    const z1 = z0 - run, len = Math.hypot(run, h), n = [0, run / len, h / len];
    quad([x0, 0, z0], [x1, 0, z0], [x1, h, z1], [x0, h, z1], n, rgb);
    quad([x1, 0, z1], [x0, 0, z1], [x0, h, z1], [x1, h, z1], [0, 0, -1], rgb);
    tri([x1, 0, z0], [x1, 0, z1], [x1, h, z1], [1, 0, 0], rgb);
    tri([x0, 0, z1], [x0, 0, z0], [x0, h, z1], [-1, 0, 0], rgb);
    quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, -1, 0], rgb);
  };
  const esfera = (cx, cy, cz, r, rgb, seg = 20, anillos = 12) => {
    const base = pos.length / 3;
    for (let i = 0; i <= anillos; i++) {
      const th = (Math.PI * i) / anillos;
      for (let j = 0; j <= seg; j++) {
        const ph = (2 * Math.PI * j) / seg, n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        pos.push(cx + r * n[0], cy + r * n[1], cz + r * n[2]); nor.push(...n); col.push(...rgb);
      }
    }
    for (let i = 0; i < anillos; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  return { pos, nor, col, idx, quad, caja, rampa, esfera };
}

// sRGB 0-255 to linear 0-1 (glTF vertex colours and baseColorFactor are linear)
const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const rgb = (r, g, b) => [lin(r), lin(g), lin(b)];
const hex = (h) => rgb(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

// ---------- GLB writer: one node per part, each part = (mesh builder, material) ----------
function glb(nombre, partes) {
  const views = [], accessors = [], meshes = [], nodes = [], materials = [], chunks = [];
  let off = 0;
  const view = (buf, target) => { const pad = Buffer.alloc((4 - (buf.length % 4)) % 4); views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target }); chunks.push(buf, pad); off += buf.length + pad.length; return views.length - 1; };
  for (const [i, p] of partes.entries()) {
    const m = p.malla, n = m.pos.length / 3;
    const P = new Float32Array(m.pos), N = new Float32Array(m.nor), C = new Float32Array(m.col);
    const I = n > 65535 ? new Uint32Array(m.idx) : new Uint16Array(m.idx);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], P[k * 3 + a]); max[a] = Math.max(max[a], P[k * 3 + a]); }
    const a0 = accessors.length;
    accessors.push({ bufferView: view(Buffer.from(P.buffer), 34962), componentType: 5126, count: n, type: "VEC3", min, max });
    accessors.push({ bufferView: view(Buffer.from(N.buffer), 34962), componentType: 5126, count: n, type: "VEC3" });
    accessors.push({ bufferView: view(Buffer.from(C.buffer), 34962), componentType: 5126, count: n, type: "VEC3" });
    accessors.push({ bufferView: view(Buffer.from(I.buffer), 34963), componentType: n > 65535 ? 5125 : 5123, count: m.idx.length, type: "SCALAR" });
    materials.push(p.material);
    meshes.push({ name: p.nombre, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1, COLOR_0: a0 + 2 }, indices: a0 + 3, material: i }] });
    nodes.push({ mesh: i, name: p.nombre });
  }
  const bin = Buffer.concat(chunks);
  const gltf = {
    asset: { version: "2.0", generator: "tools/plantilla-qa-range.mjs", copyright: "CC0 1.0 (Numen Games, own work)" },
    scene: 0, scenes: [{ name: nombre, nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  const json = Buffer.from(JSON.stringify(gltf), "utf8");
  const jsonPadded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + bin.length, 8);
  jh.writeUInt32LE(jsonPadded.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const bytes = Buffer.concat([header, jh, jsonPadded, bh, bin]);
  // the model's own box (what `solido` collides with) and its triangle count
  let tris = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of partes) { tris += p.malla.idx.length / 3; for (let k = 0; k < p.malla.pos.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.malla.pos[k + a]); hi[a] = Math.max(hi[a], p.malla.pos[k + a]); } }
  // the box in steps of 1 cm (the schema's step), rounded outward so it still holds the model
  return { bytes, sha: sha(bytes), caja: [...lo.map((v) => Math.floor(v * 100 + 1e-6) / 100), ...hi.map((v) => Math.ceil(v * 100 - 1e-6) / 100)], tris };
}
const mate = (nombre, { rough = 0.85, metal = 0, base = [1, 1, 1, 1], emisivo, alfa } = {}) => ({
  name: nombre, pbrMetallicRoughness: { baseColorFactor: base, metallicFactor: metal, roughnessFactor: rough },
  ...(emisivo ? { emissiveFactor: emisivo } : {}), ...(alfa ? { alphaMode: "BLEND", doubleSided: true } : {}),
});

const modelos = []; // {id, nombre, glb, colision}
const piedra = hex("#C9C2B6"), marca = hex("#3A3A3A");

// ---------- west: movement course (one model, collision by its triangles) ----------
{
  const m = malla();
  const ANCHO = 1.6, PASO_X = 2.6;
  // stairs: 6 steps of tread 0.4 m, then a 1.6 m landing; they go up toward -z from z = -2
  [[0.10, "#E2A36B"], [0.18, "#D98A4E"], [0.25, "#C8703A"], [0.35, "#A9552A"]].forEach(([alto, c], i) => {
    const x0 = -8 - i * PASO_X, x1 = x0 + ANCHO;
    for (let s = 0; s < 6; s++) m.caja(x0, 0, -2 - (s + 1) * 0.4, x1, (s + 1) * alto, -2 - s * 0.4, hex(c));
    m.caja(x0, 0, -2 - 6 * 0.4 - 1.6, x1, 6 * alto, -2 - 6 * 0.4, hex(c));
  });
  // ramps: rise 1.5 m at 15/25/35/45 degrees, then a 1.6 m landing
  [[15, "#7FA7D9"], [25, "#5B8BC9"], [35, "#3E6FB3"], [45, "#2A5394"]].forEach(([grados, c], i) => {
    const x0 = -8 - (4 + i) * PASO_X, x1 = x0 + ANCHO, h = 1.5, run = h / Math.tan((grados * Math.PI) / 180);
    m.rampa(x0, x1, -2, run, h, hex(c));
    m.caja(x0, 0, -2 - run - 1.6, x1, h, -2 - run, hex(c));
  });
  // ledges: 1.6 × 1.6 m blocks of 0.5 … 3 m, south of the stairs (z = 3 … 4.6)
  [[0.5, "#9BD39B"], [1.0, "#74C174"], [1.5, "#4FA94F"], [2.0, "#358E35"], [2.5, "#237323"], [3.0, "#145A14"]].forEach(([alto, c], i) => {
    const x0 = -8 - i * PASO_X;
    m.caja(x0, 0, 3, x0 + ANCHO, alto, 4.6, hex(c));
  });
  // gaps: pads 1 m high, 2 m long, with gaps of 1 … 5 m between them, running west along z = 8 … 9.6
  {
    let x = -8;
    m.caja(x - 2, 0, 8, x, 1, 9.6, hex("#E8B04A")); x -= 2;
    for (const hueco of [1, 2, 3, 4, 5]) { x -= hueco; m.caja(x - 2, 0, 8, x, 1, 9.6, hex("#E8B04A")); x -= 2; }
  }
  // low ceilings: a beam 0.3 m thick over a 1.6 m wide passage, clear height 1.4 / 1.7 / 2.0 / 2.3 m (z = 13 … 14.6)
  [1.4, 1.7, 2.0, 2.3].forEach((libre, i) => {
    const x0 = -8 - i * PASO_X;
    m.caja(x0 - 0.3, 0, 13, x0, libre + 0.3, 14.6, hex("#8E7CC3"));
    m.caja(x0 + ANCHO, 0, 13, x0 + ANCHO + 0.3, libre + 0.3, 14.6, hex("#8E7CC3"));
    m.caja(x0, libre, 13, x0 + ANCHO, libre + 0.3, 14.6, hex("#6A55A8"));
  });
  modelos.push({ id: "pista", nombre: "Movement course: stairs, ramps, ledges, gaps, ceilings", glb: glb("pista", [{ nombre: "pista", malla: m, material: mate("pista") }]), colision: "malla" });
}

// ---------- north-west: parkour circuit (one model, collision by its triangles) ----------
// Jump 1.5 m, double jump about 3 m, run 6 m/s: every gap and step below is within reach, the later ones only just.
{
  const m = malla();
  const paso = ["#2EC4B6", "#3BB2C8", "#4A9FD9", "#5B8BE6", "#7377EE", "#8C64EC", "#A652E2", "#BF43CF", "#D437B4", "#E33194"];
  const color = (i) => hex(paso[Math.min(paso.length - 1, i)]);
  const Z = -16; // leg 1 runs west along z = -16
  let x = -4, nivel = 0;
  m.caja(x - 2, 0, Z - 1, x, 0.4, Z + 1, color(0)); x -= 2; // start pad
  [[0.8, 1.5], [1.2, 1.5], [1.6, 2], [2.0, 2], [2.4, 2.5]].forEach(([alto, hueco]) => { x -= hueco; m.caja(x - 1, 0, Z - 0.5, x, alto, Z + 0.5, color(++nivel)); x -= 1; });
  m.caja(x - 6, 0, Z - 0.2, x, 2.4, Z + 0.2, color(++nivel)); x -= 6;      // beam, 0.4 m wide
  x -= 3; m.caja(x - 2, 0, Z - 1, x, 2.4, Z + 1, color(++nivel)); x -= 2;   // a 3 m gap at a run
  // leg 2 runs north (-z) from the corner
  const X = x + 1; let z = Z - 1;
  m.caja(X - 1, 0, z - 2.5, X + 1, 4.6, z - 0.5, color(++nivel)); z -= 2.5;  // a 2.2 m wall: double jump
  [[0.6, 1.8], [-0.6, 1.8], [0.6, 1.8], [-0.6, 1.8]].forEach(([dx, hueco]) => { z -= hueco; m.caja(X + dx - 0.4, 0, z - 0.8, X + dx + 0.4, 4.6, z, color(nivel)); z -= 0.8; });
  z -= 5; m.caja(X - 1.5, 0, z - 3, X + 1.5, 4.6, z, color(++nivel)); z -= 3; // a 5 m gap: run and double jump
  // leg 3: stairs back down, east along the far edge (rise 0.4, tread 0.6), then the ground leads back to the start
  const zc = z + 1.5;
  for (let s = 0; s < 11; s++) { const x0 = X + 1.5 + s * 0.6; m.caja(x0, 0, zc - 1, x0 + 0.6, 4.6 - (s + 1) * 0.4, zc + 1, color(nivel)); }
  modelos.push({ id: "parkour", nombre: "Parkour circuit: jump, beam, double jump, gaps", glb: glb("parkour", [{ nombre: "parkour", malla: m, material: mate("parkour") }]), colision: "malla" });
}

// ---------- north: colour wall (24 patches) + grey ramp (11 steps) ----------
{
  const m = malla();
  const Z = -12, X0 = 2;
  m.caja(X0 - 0.2, 0, Z - 0.3, X0 + 6 * 1.0 + 0.2, 4.4, Z, marca); // the wall, dark so the patches read
  // a classic 24-patch chart (approximate sRGB values of the well-known colour checker)
  const carta = ["#735244", "#C29682", "#627A9D", "#576C43", "#8580B1", "#67BDAA",
                 "#D67E2C", "#505BA6", "#C15A63", "#5E3C6C", "#9DBC40", "#E0A32E",
                 "#383D96", "#469449", "#AF363C", "#E7C71F", "#BB5695", "#0885A1",
                 "#F3F3F2", "#C8C8C8", "#A0A0A0", "#7A7A79", "#555555", "#343434"];
  carta.forEach((c, i) => {
    const col = i % 6, fila = Math.floor(i / 6), x = X0 + col * 1.0 + 0.05, y = 4.2 - (fila + 1) * 0.75;
    m.quad([x, y, Z + 0.01], [x + 0.9, y, Z + 0.01], [x + 0.9, y + 0.65, Z + 0.01], [x, y + 0.65, Z + 0.01], [0, 0, 1], hex(c));
  });
  for (let k = 0; k <= 10; k++) { // grey ramp, 0 % … 100 % in sRGB steps of 10 %
    const g = Math.round((255 * k) / 10), w = 6 / 11, x = X0 + k * w;
    m.quad([x, 0.3, Z + 0.01], [x + w, 0.3, Z + 0.01], [x + w, 0.9, Z + 0.01], [x, 0.9, Z + 0.01], [0, 0, 1], rgb(g, g, g));
  }
  modelos.push({ id: "carta", nombre: "Colour wall: 24 patches and a grey ramp", glb: glb("carta", [{ nombre: "carta", malla: m, material: mate("carta", { rough: 0.9 }) }]), colision: "caja" });
}

// ---------- east: materials ----------
{
  const pedestales = malla();
  const plastico = [], metal = [];
  const X0 = 12, Z1 = -3, Z2 = 0;
  [0, 0.25, 0.5, 0.75, 1].forEach((rough, i) => {
    const x = X0 + i * 1.6;
    pedestales.caja(x - 0.4, 0, Z1 - 0.4, x + 0.4, 0.8, Z1 + 0.4, piedra);
    pedestales.caja(x - 0.4, 0, Z2 - 0.4, x + 0.4, 0.8, Z2 + 0.4, piedra);
    const p = malla(); p.esfera(x, 1.3, Z1, 0.5, [1, 1, 1]); plastico.push({ nombre: `plastic_rough_${rough}`, malla: p, material: mate(`plastic_rough_${rough}`, { rough, base: [...hex("#C8323C"), 1] }) });
    const q = malla(); q.esfera(x, 1.3, Z2, 0.5, [1, 1, 1]); metal.push({ nombre: `metal_rough_${rough}`, malla: q, material: mate(`metal_rough_${rough}`, { rough, metal: 1, base: [...hex("#E6C27A"), 1] }) });
  });
  const brillo = malla(); brillo.caja(X0 + 8 - 0.4, 0, Z1 - 0.4, X0 + 8 + 0.4, 0.8, Z1 + 0.4, [1, 1, 1]);
  const cristal = malla(); cristal.caja(X0 + 8 - 0.6, 0, Z2 - 0.03, X0 + 8 + 0.6, 2, Z2 + 0.03, [1, 1, 1]);
  modelos.push({ id: "materiales", nombre: "Materials: plastic and metal, mirror to matte", colision: "caja", glb: glb("materiales", [
    { nombre: "pedestales", malla: pedestales, material: mate("piedra") }, ...plastico, ...metal,
    { nombre: "brillo", malla: brillo, material: mate("brillo", { base: [...hex("#40E0FF"), 1], emisivo: hex("#40E0FF") }) },
    { nombre: "cristal", malla: cristal, material: mate("cristal", { rough: 0.05, base: [...hex("#BFE6FF"), 0.3], alfa: true }) },
  ]) });
}

// ---------- south: contrast floors ----------
{
  const m = malla();
  const tonos = ["#050505", "#333333", "#777777", "#BBBBBB", "#FAFAFA", "#B3262E", "#2E8B3A", "#2C4FB0", "#E8C11C", "#8C5A3C"];
  tonos.forEach((c, i) => { const x = 2 + (i % 5) * 2.2, z = 6 + Math.floor(i / 5) * 2.2; m.caja(x, 0, z, x + 2, 0.02, z + 2, hex(c)); });
  modelos.push({ id: "suelos", nombre: "Contrast floors: black to white and colours", glb: glb("suelos", [{ nombre: "suelos", malla: m, material: mate("suelos", { rough: 0.8 }) }]), colision: "ninguna" });
}

// ---------- far east: distance posts every 10 m ----------
{
  const m = malla();
  for (let d = 10; d <= 100; d += 10) {
    const c = d % 50 === 0 ? hex("#D0312D") : d % 20 === 0 ? hex("#FAFAFA") : hex("#1E1E1E");
    m.caja(d - 0.15, 0, -6.15, d + 0.15, 3, -5.85, c);
    m.caja(d - 0.4, 3, -6.4, d + 0.4, 3.2, -5.6, hex("#E8C11C"));
  }
  modelos.push({ id: "postes", nombre: "Distance posts every 10 m up to 100 m", glb: glb("postes", [{ nombre: "postes", malla: m, material: mate("postes") }]), colision: "ninguna" });
}

// ---------- the house library pieces placed too: round figures on the contrast floors, lanterns by the materials ----------
const biblioteca = JSON.parse(readFileSync(join(motor, "features/objetos/biblioteca.json"), "utf8")).modelos;
const casa = (id) => { const m = biblioteca.find((b) => b.id === id); if (!m) throw new Error(`library piece ${id} missing`); return m.modelo; };
const sueltos = [
  { modelo: casa("bolita-bn"), nombre: "Round figure, black and white, on black", x: 3, z: 7 },
  { modelo: casa("bolita-rica-ambar"), nombre: "Round figure, amber, on white", x: 11.8, z: 7 },
  { modelo: casa("bolita-rica-turquesa"), nombre: "Round figure, turquoise, on mid grey", x: 7.4, z: 7 },
  { modelo: casa("bolita-rica-coral"), nombre: "Round figure, coral, on red", x: 3, z: 9.2 },
  { modelo: casa("bolita-rica-verde"), nombre: "Round figure, green, on green", x: 5.2, z: 9.2 },
  { modelo: casa("bolita-rica-mayor"), nombre: "Big round figure on blue", x: 7.4, z: 9.2 },
  { modelo: casa("farolillo"), nombre: "Lantern 1", x: 12, z: 2.5, escala: 4 },
  { modelo: casa("farolillo"), nombre: "Lantern 2", x: 15.2, z: 2.5, escala: 4 },
  { modelo: casa("farolillo"), nombre: "Lantern 3", x: 18.4, z: 2.5, escala: 4 },
];

// ---------- the template folder ----------
const blank = join(motor, "plantillas/blank-world");
rmSync(join(destino, "datos"), { recursive: true, force: true }); // only what this run makes: an old model never lingers
cpSync(join(blank, "entorno"), join(destino, "entorno"), { recursive: true });
for (const f of ["LICENSE.md"]) cpSync(join(blank, "aventura", f), join(destino, "aventura", f));
mkdirSync(join(destino, "datos/activos"), { recursive: true });
mkdirSync(join(destino, "aventura/idiomas"), { recursive: true });

const ficha = {
  formato: "ficha@1", nombre: "QA Range", version: "1.0.0", creador: "Numen Games", dueno: "pending",
  descripcion: "A test range to check how the engine looks and moves on every device: a movement course, a parkour circuit, a colour wall, materials, contrast floors and distance posts. Change the hour of the day to see it at night.",
  notas: "Template qa-range of the engine (MOTOR_PLANTILLA=qa-range), written by tools/plantilla-qa-range.mjs (own work, CC0). Nothing here is a game: it is a ruler.",
};
writeFileSync(join(destino, "aventura/ficha.json"), JSON.stringify(ficha, null, 2) + "\n");
writeFileSync(join(destino, "aventura/idiomas/es.ficha.json"), JSON.stringify({ ...ficha, nombre: "Campo de pruebas", descripcion: "Un campo para comprobar cómo se ve y cómo se mueve el motor en cada aparato: pista de movimiento, circuito de parkour, pared de colores, materiales, suelos de contraste y postes de distancia. Cambia la hora del día para verlo de noche.", notas: "Plantilla qa-range del motor (MOTOR_PLANTILLA=qa-range), escrita por tools/plantilla-qa-range.mjs (obra propia, CC0). Aquí nada es un juego: es una regla de medir." }, null, 2) + "\n");

const entorno = JSON.parse(readFileSync(join(destino, "entorno/entorno.json"), "utf8"));
entorno.hitos = false; entorno.rejilla = true;
entorno.aparicion = { x: 0, z: 2, radio: 1, giro: 0 };
entorno.notas = "QA Range: the clear day and plain ground of the blank world, with the 1 m grid on so distances read. People appear between the zones: the movement course to the west, the parkour circuit to the north-west, the colour wall to the north, materials to the east, contrast floors to the south.";
writeFileSync(join(destino, "entorno/entorno.json"), JSON.stringify(entorno, null, 2) + "\n");

// north-east: the training yard — two dummies that only receive (features/lucha bestiario `entrenamiento`), between the colour wall and the distance posts
writeFileSync(join(destino, "entorno/lucha.json"), JSON.stringify({
  schema: "numinia-engine/lucha@1",
  criaturas: [
    { id: "muneco-1", especie: "muneco-entrenamiento", x: 14, y: 0, z: -10 },
    { id: "muneco-2", especie: "muneco-armadura", x: 17.5, y: 0, z: -10 },
  ],
  notas: "Training yard north-east of the entry point: two dummies that only receive (one bare, one with 40 % armour). They never strike back and count the damage of every blow and ability. No other creatures.",
}, null, 2) + "\n");

const T = "2026-12-05T00:00:00.000Z", V = 8, lineas = [];
const k = (key, value) => lineas.push(JSON.stringify({ t: T, v: V, op: "k", key, value }));
const s = (key, value) => lineas.push(JSON.stringify({ t: T, v: V, op: "s", key, value }));
const BASE = { rx: 0, rz: 0, sx: 1, sy: 1, sz: 1, decorado: false, fijado: true, animar: true, tipo: "modelo", ext: "glb", oculto: false, volumen: 1, alcance: "burbuja", radio: 8, grupo: "auto", huecoAncho: 0, huecoAlto: 0, huecoLleno: false, enlace: "" };
let n = 1;
const resumen = [];
for (const m of [...modelos, ...sueltos]) if (Buffer.byteLength(m.nombre) > 60) throw new Error(`name over 60 bytes: ${m.nombre}`);
for (const m of modelos) {
  writeFileSync(join(destino, "datos/activos", `${m.glb.sha}.glb`), m.glb.bytes);
  const id = `o${(n++).toString(36)}`, solido = m.colision !== "ninguna", c = m.glb.caja;
  s(id, { modelo: m.glb.sha, x: 0, y: 0, z: 0, ry: 0, nombre: m.nombre, ...BASE, solido, colision: m.colision,
    ...(solido ? { bx0: c[0], by0: c[1], bz0: c[2], bx1: c[3], by1: c[4], bz1: c[5] } : { bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 }) });
  if (solido) k(`c:${id}`, c);
  k(`s:${id}`, 0);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
  resumen.push(`${m.id}: ${m.glb.tris} triangles, ${m.glb.bytes.length} bytes, ${m.colision}`);
}
for (const o of sueltos) {
  const id = `o${(n++).toString(36)}`;
  s(id, { modelo: o.modelo, x: o.x, y: 0, z: o.z, ry: 180, nombre: o.nombre, ...BASE, ...(o.escala ? { sx: o.escala, sy: o.escala, sz: o.escala } : {}), solido: false, colision: "ninguna", bx0: 0, by0: 0, bz0: 0, bx1: 0, by1: 0, bz1: 0 });
  k(`s:${id}`, 0);
  k(`a:${id}`, { autor: null, nombre: null, cuando: T });
}
k("siguiente", n);
writeFileSync(join(destino, "datos/objetos.jsonl"), lineas.join("\n") + "\n");
console.log(resumen.join("\n"));
console.log(`${n - 1} things -> ${destino}`);
