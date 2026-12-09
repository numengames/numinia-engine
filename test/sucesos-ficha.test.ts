// sucesos Y48b: the plaza's event card, pure (apps/plaza/sucesos-logica.ts): which event it shows and what each line says.
import { test } from "node:test";
import assert from "node:assert/strict";
import { elegir, lineas } from "../apps/plaza/sucesos-logica.ts";
import type { Suceso } from "../features/sucesos/client.ts";

const s = (o: Partial<Suceso>): Suceso => ({ id: "a", nombre: "Lluvia", x: 0, y: 0, z: 0, radio: 8, fase: "dormido", quedan: 0, progreso: 0, ayudan: 0, texto: "", ...o });

test("elegir: the running event first, then the announced one; a sleeping one only for who may launch; ties go to the lowest id; none = no card", () => {
  const dormido = s({ id: "d" }), anunciado = s({ id: "b", fase: "anunciado", quedan: 5 }), curso = s({ id: "z", fase: "curso", progreso: 300 }), curso2 = s({ id: "c", fase: "curso" });
  assert.equal(elegir([dormido, anunciado, curso], false)?.id, "z");
  assert.equal(elegir([curso, curso2], false)?.id, "c", "the lowest id when two run");
  assert.equal(elegir([dormido, anunciado], false)?.id, "b");
  assert.equal(elegir([dormido], false), null, "a sleeping event is not worth a card for a visitor");
  assert.equal(elegir([dormido], true)?.id, "d", "who directs gets it to launch it");
  assert.equal(elegir([], true), null);
});

test("lineas: announced counts down, running shows whole percent and how many help, asleep offers «Launch»; names stay as given (text, not HTML)", () => {
  const a = lineas(s({ fase: "anunciado", quedan: 7 }));
  assert.match(a.estado, /7 s/); assert.equal(a.porcentaje, 0); assert.equal(a.lanzable, false);
  const c = lineas(s({ fase: "curso", progreso: 507, ayudan: 3 }));
  assert.match(c.estado, /50 %/); assert.equal(c.porcentaje, 50); assert.match(c.ayudan, /3 (people|personas)/);
  assert.match(lineas(s({ fase: "curso", progreso: 100, ayudan: 1 })).ayudan, /1 (person|persona)\b/);
  assert.match(lineas(s({ fase: "curso", ayudan: 0 })).ayudan, /nobody|sin nadie/);
  assert.equal(lineas(s({ fase: "curso", progreso: 5000 })).porcentaje, 100, "never above 100");
  const d = lineas(s({ nombre: "<b>Lluvia</b>" }));
  assert.equal(d.titulo, "<b>Lluvia</b>"); assert.equal(d.porcentaje, null); assert.equal(d.lanzable, true);
});
