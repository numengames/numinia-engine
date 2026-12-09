// J13b: the minimap of the VR panel — its arithmetic is the computer's minimap's (north up or turning with the camera, you at the centre, what is
// out of range pinned to the rim only when its kind says so), the chosen row is ringed and on top, and the same state gives the very same numbers
// (the panel repaints only when what it says changes). Pure logic: no browser, no headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearRegistro, yawDePaso, type Marcador } from "../packages/client/src/mapa.ts";
import { miniVR, pieMini, LADO_MINI, PUNTOS_MINI_MAX } from "../apps/plaza/minimapa-vr-logica.ts";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";

fijarIdioma("es");
const reg = crearRegistro();
const marc = (id: string, tipo: string, nombre: string, x: number, z: number): Marcador => ({ id, tipo, nombre, x, z });
const C = LADO_MINI / 2;
const base = { tipo: (t: string) => reg.tipo(t), yo: { x: 10, z: 20, yaw: 0 }, gira: false, radioM: 30 };
const marcadores: Marcador[] = [
  marc("tu", "tu", "Tú", 10, 20),
  marc("p7", "persona", "Ana", 10, 5),      // 15 m north of you
  marc("p9", "agente", "Lía", 25, 20),      // 15 m east
  marc("c:farol:f1", "objeto", "Farol", 10, 20.5),
  marc("c:lejos:l1", "objeto", "Lejana", 10, 400), // far outside the 30 m
];
const por = (m: ReturnType<typeof miniVR>, id: string) => m.puntos.find((p) => p.id === id);

test("north up: north is up, east is right, you are the centre arrow pointing where you face", () => {
  const m = miniVR({ ...base, marcadores });
  const ana = por(m, "p7")!, lia = por(m, "p9")!;
  assert.equal(ana.px, C, "straight above you");
  assert.ok(ana.py < C && Math.abs(C - ana.py - (C - 4) / 2) <= 1, "15 m of a 30 m radius is half-way to the rim");
  assert.equal(lia.py, C); assert.ok(lia.px > C, "east is to the right");
  assert.equal(m.gira, false); assert.equal(m.norte.grados, 0); assert.equal(m.norte.x, C);
  assert.equal(m.yo!.ang, 0, "facing north: the arrow up");
  assert.equal(miniVR({ ...base, marcadores, yo: { x: 10, z: 20, yaw: Math.PI / 2 } }).yo!.ang, -90, "turned left 90°: the arrow points left");
  assert.equal(por(m, "tu"), undefined, "you are not a point, you are the arrow");
});

test("turning with the camera: what you face is up, north swings round the rim", () => {
  const yaw = yawDePaso(15, 0); // facing east
  const m = miniVR({ ...base, marcadores, yo: { x: 10, z: 20, yaw }, gira: true });
  assert.equal(m.gira, true);
  assert.equal(m.yo!.ang, 0, "the map turns, so your arrow stays up");
  const lia = por(m, "p9")!;
  assert.equal(lia.px, C, "the one you face (east) is straight up now");
  assert.ok(lia.py < C);
  assert.ok(Math.abs(m.norte.grados) === 90, "north is now on a side of the rim");
  assert.notEqual(m.norte.x, C);
});

test("out of range: only the kinds that point the way are pinned to the rim, as arrows", () => {
  const m = miniVR({ ...base, marcadores: [...marcadores, marc("destino", "destino", "Meta", 10, -400)] });
  assert.equal(por(m, "c:lejos:l1"), undefined, "a far plain thing is not drawn");
  const meta = por(m, "destino")!;
  assert.equal(meta.fuera, true);
  assert.ok(Math.hypot(meta.px - C, meta.py - C) <= C, "inside the disc");
  assert.ok(Math.abs(meta.ang) <= 1, "north of you: the arrow points up");
});

test("the chosen row is always drawn (pinned if far), on top of the rest, and flagged", () => {
  const m = miniVR({ ...base, marcadores, elegido: "c:lejos:l1" });
  const l = por(m, "c:lejos:l1")!;
  assert.equal(l.elegido, true); assert.equal(l.fuera, true);
  assert.equal(m.puntos[m.puntos.length - 1].id, "c:lejos:l1", "last = on top");
  assert.equal(m.puntos.filter((p) => p.elegido).length, 1);
  const cerca = miniVR({ ...base, marcadores, elegido: "p7" });
  assert.equal(cerca.puntos.at(-1)!.id, "p7"); assert.equal(por(cerca, "p9")!.elegido, false);
});

test("every marker keeps its kind's colour and shape (colour alone never tells kinds apart)", () => {
  const m = miniVR({ ...base, marcadores });
  assert.equal(por(m, "p7")!.color, reg.tipo("persona").color); assert.equal(por(m, "p7")!.forma, reg.tipo("persona").forma);
  assert.equal(por(m, "p9")!.forma, reg.tipo("agente").forma);
  assert.notEqual(por(m, "p9")!.forma + por(m, "p9")!.color, por(m, "p7")!.forma + por(m, "p7")!.color);
});

test("the same state gives the same numbers, whole px only: a still world never repaints the panel", () => {
  const a = JSON.stringify(miniVR({ ...base, marcadores })), b = JSON.stringify(miniVR({ ...base, marcadores: [...marcadores].reverse() }));
  assert.equal(a, b, "the order the markers arrive in does not matter");
  const m = miniVR({ ...base, marcadores: [marc("p7", "persona", "Ana", 10.0004, 5.3333)], yo: { x: 10.0001, z: 20.0003, yaw: 0.0001 } });
  for (const p of m.puntos) { assert.ok(Number.isInteger(p.px) && Number.isInteger(p.py) && Number.isInteger(p.ang)); }
  assert.ok(Number.isInteger(m.yo!.ang) && Number.isInteger(m.norte.grados));
  const quieto = JSON.stringify(miniVR({ ...base, marcadores: [marc("p7", "persona", "Ana", 10.0004, 5.3333)], yo: { x: 10.0001, z: 20.0003, yaw: 0.0001 } }));
  assert.equal(JSON.stringify(m), quieto);
});

test("a crowd is capped, keeping the kinds that matter most and the chosen one", () => {
  const mucho: Marcador[] = [];
  for (let i = 0; i < 300; i++) mucho.push(marc(`c:x:${i}`, "objeto", `Cosa ${i}`, 10 + (i % 20) * 0.5, 20 + Math.floor(i / 20) * 0.5));
  mucho.push(marc("p1", "persona", "Ana", 12, 22));
  const m = miniVR({ ...base, marcadores: mucho, elegido: "c:x:299" });
  assert.equal(m.puntos.length, PUNTOS_MINI_MAX);
  assert.ok(por(m, "p1"), "a person outranks plain objects");
  assert.equal(m.puntos.at(-1)!.id, "c:x:299", "the chosen one is kept and on top");
});

test("the words under the map say how it is turned and how far it reaches", () => {
  assert.equal(pieMini({ gira: false, radioM: 30 }), "Norte arriba. 30 m alrededor.");
  assert.match(pieMini({ gira: true, radioM: 60 }), /^Gira contigo: lo que miras queda arriba\. 60 m alrededor\.$/);
  fijarIdioma("en");
  try { assert.equal(pieMini({ gira: false, radioM: 15 }), "North up. 15 m around."); } finally { fijarIdioma("es"); }
});
