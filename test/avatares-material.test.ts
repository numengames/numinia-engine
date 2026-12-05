import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three/webgpu";
import { AUTOLUZ, materialAvatar } from "../packages/render/src/avatar-material.ts";
import { GAMMA_MIN, MEDIANA_MIN, OBJETIVO, aclarar, gammaPara, medianaLuz, texturaDe } from "../tools/aclarar-avatar.ts";

// The default avatar drew as a black silhouette. Two causes, two checks: the material conversion must keep the colour map in
// the colour space the loader gave it and add a self-light made of the same map (a world with little ambient light), and the
// default avatar's own texture must not be near-black (its median was 38/255).

test("avatar material: Lambert keeps the colour map (sRGB), the tint, transparency and side; the self-light is the same map", () => {
  const mapa = new THREE.Texture(); mapa.colorSpace = THREE.SRGBColorSpace;
  const viejo = new THREE.MeshStandardMaterial({ map: mapa, color: 0x8899aa, transparent: true, opacity: 0.8, alphaTest: 0.3, side: THREE.DoubleSide, name: "cuerpo" });
  const m = materialAvatar(viejo);
  assert.equal(m.type, "MeshLambertMaterial");
  assert.equal(m.map, mapa);
  assert.equal(m.map?.colorSpace, THREE.SRGBColorSpace, "the picture stays sRGB: the conversion never re-reads it as linear");
  assert.equal(m.color.getHex(), viejo.color.getHex());
  assert.equal(m.transparent, true); assert.equal(m.opacity, 0.8); assert.equal(m.alphaTest, 0.3); assert.equal(m.side, THREE.DoubleSide); assert.equal(m.name, "cuerpo");
  assert.equal(m.emissiveMap, mapa, "same texture object: no new texture memory");
  const esperado = viejo.color.clone().multiplyScalar(AUTOLUZ);
  assert.ok(Math.abs(m.emissive.r - esperado.r) < 1e-9 && Math.abs(m.emissive.g - esperado.g) < 1e-9 && Math.abs(m.emissive.b - esperado.b) < 1e-9, "the self-light is the tint times AUTOLUZ");
  assert.notEqual(m.color, viejo.color, "its own colour object: disposing the old material changes nothing");
});

test("avatar material: no map and no colour (a bare material) → white Lambert with a grey self-light, never black", () => {
  const m = materialAvatar({ type: "Whatever", transparent: false, opacity: 1, alphaTest: 0, side: THREE.FrontSide, name: "" } as unknown as THREE.Material);
  assert.equal(m.map, null); assert.equal(m.emissiveMap, null);
  assert.equal(m.color.getHex(), 0xffffff);
  assert.ok(m.emissive.r > 0.4 && m.emissive.r < 0.6);
});

test("avatar material: the self-light is a fraction, so a lit avatar is not washed out (0 < AUTOLUZ ≤ 0.6)", () => {
  assert.ok(AUTOLUZ > 0 && AUTOLUZ <= 0.6);
});

test("texture lift: a dark picture reaches the target median, alpha is kept, a bright one is left alone, running twice does nothing", () => {
  const dark = new Uint8Array(4 * 1000);
  for (let i = 0; i < 1000; i++) { const v = 20 + (i % 40); dark.set([v, v, v, i % 10 === 0 ? 128 : 255], i * 4); }
  const antes = medianaLuz(dark);
  assert.ok(antes < MEDIANA_MIN);
  const g = gammaPara(antes);
  assert.ok(g < 1 && g >= GAMMA_MIN);
  const claro = aclarar(dark, g);
  assert.ok(Math.abs(medianaLuz(claro) - OBJETIVO) <= 2, `median ${medianaLuz(claro)} should be near ${OBJETIVO}`);
  for (let i = 0; i < dark.length; i += 4) assert.equal(claro[i + 3], dark[i + 3], "alpha untouched");
  assert.equal(gammaPara(medianaLuz(claro)), 1, "already bright enough: the tool skips it");
  assert.equal(gammaPara(200), 1);
  const blanco = aclarar(new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]), 0.5);
  assert.deepEqual([...blanco], [255, 255, 255, 255, 0, 0, 0, 255], "black and white stay where they are");
});

test("default avatar: its colour texture is not near-black (median ≥ MEDIANA_MIN; it was 38/255 and drew as a silhouette in the shade)", async () => {
  const catalogo = JSON.parse(readFileSync("activos/avatares/catalogo.json", "utf8"));
  const porDefecto = catalogo.modelos[0]; // the first of the catalogue is what a player who has not chosen wears
  const img = await texturaDe(new Uint8Array(readFileSync(porDefecto.fichero)));
  assert.ok(img, `${porDefecto.fichero}: needs a WebP colour texture inside`);
  const mediana = medianaLuz(img.data);
  assert.ok(mediana >= MEDIANA_MIN, `${porDefecto.fichero}: texture median ${mediana}/255 < ${MEDIANA_MIN}: run node tools/aclarar-avatar.ts`);
});
