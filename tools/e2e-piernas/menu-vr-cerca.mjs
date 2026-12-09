// e2e leg rediseño v2 story E, part 4 of 4 («Lo cercano»; the others: menu-vr, menu-vr-reloj, menu-vr-chat; set-up in tools/e2e-menu-vr-comun.mjs).
// J13a: page A enters VR with IWER (Quest 3), page B is someone else here. The ninth row lists what is around with the computer's sentence; «Ver»
// (ray + trigger) shows the card as words in 3D, «Volver» comes back. The same rows without a gesture: menuVR.cerca.
// J13b: the minimap — the list's first row opens it (ray + trigger); the card has the map beside it, you at the centre, the chosen thing ringed;
// «Siguiente»/«Anterior» step through the list; the computer's setting (turn with the camera) is obeyed; a still map is not repainted; the same
// map without a gesture: menuVR.cerca.mini(). J13c: the map's data keeps following the world while in VR — B walks away and A's row, minimap point and
// painted panel follow, with the computer's 2D minimap not drawing. Not a Quest: IWER only. Env: BASE, SERVER_HTTP (tools/auto.sh e2e); CANVAS=<dir> also writes the
// menu's canvas there (vr-menu-cercano*.png).
import { correr, ID_SECCION } from "../e2e-menu-vr-comun.mjs";

await correr("MENU-VR-CERCA", { conB: true }, async (s) => {
  const { a, paso, ctl, esperar, lienzo, abrirMenu, pulsarZona, pulsarHasta } = s;
  await s.entrarVR();
  paso("se abre el menú con el reloj", await abrirMenu());
  // B is listed and heard only within reach: go next to B first, as in the old single leg
  await s.irJuntoAB();
  paso("rayo + gatillo en «Lo cercano» cambia de sección", await pulsarHasta(ID_SECCION(8), () => globalThis.__numinia.view.vr.menu.vista === "cercanos"));
  // the map names a person by the kind's own words («Persona 1»), exactly as the computer's list does: the check reads the row, not B's account name
  const rowB = await esperar(() => globalThis.__numinia.menuVR.cerca.filas().some((f) => / \(Persona\), /.test(f.texto)), null, 6000);
  const filasVR = await ctl(() => globalThis.__numinia.menuVR.cerca.filas().map((f) => f.texto));
  const textoB = filasVR.find((t) => / \(Persona\), /.test(t)) ?? "", nombreP = textoB.replace(/ \(Persona\), .*$/, "");
  paso("«Lo cercano» lista a la otra persona con la frase del ordenador: «Nombre (Persona), a N m, lado»", rowB && /^.+ \(Persona\), (aquí mismo|a menos de 1 m|a \d+ m)/.test(textoB), { filasVR });
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await a.waitForTimeout(300);
  const eLista = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("el panel dibuja esas filas, cada una con su botón «Ver»", eLista.contenido === "lista" && eLista.filas.includes(textoB) && eLista.botones >= eLista.filas.length, { contenido: eLista.contenido, filas: eLista.filas, botones: eLista.botones });
  await lienzo("menu", "vr-menu-cercano");
  const filaDeB = eLista.filasBotones.findIndex((t) => t === textoB);
  paso("rayo + gatillo en «Ver» de esa persona muestra su ficha", filaDeB >= 0 && await pulsarHasta(100 + filaDeB, () => globalThis.__numinia.view.vr.menu.estado().contenido === "ficha"), { filaDeB });
  const eFicha = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("la ficha dice el nombre, el tipo y dónde está (palabras, no solo un dibujo)", eFicha.filas[0] === nombreP && /Persona/.test(eFicha.filas[1] ?? "") && /aquí mismo|menos de 1 m|\d+ m/.test(eFicha.filas[1] ?? ""), { filas: eFicha.filas, nombreP });
  paso("y sin gesto se sabe cuál es", (await ctl(() => globalThis.__numinia.menuVR.cerca.elegida())) !== null);
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-cercano-ficha");
  paso("«Volver» (rayo + gatillo) deja la ficha y vuelve a la lista", await pulsarHasta(100, () => globalThis.__numinia.view.vr.menu.estado().contenido === "lista"));
  paso("sin gesto: elegir y volver con menuVR.cerca", await ctl(() => { const c = globalThis.__numinia.menuVR.cerca, id = c.filas()[0]?.id; return !!id && c.elegir(id) && c.elegida() === id && globalThis.__numinia.view.vr.menu.estado().contenido === "ficha" && c.elegir(null) && c.elegida() === null; }));
  // J13b: the minimap — the list's first row opens it (ray + trigger)
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await a.waitForTimeout(200);
  const eMini0 = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("la primera fila de «Lo cercano» es el minimapa", eMini0.contenido === "lista" && eMini0.filas[0] === "Minimapa" && eMini0.filasBotones[0] === "Minimapa", { filas: eMini0.filas });
  paso("rayo + gatillo en «Ver» del minimapa lo abre, sin nada elegido", await pulsarHasta(100, () => globalThis.__numinia.view.vr.menu.estado().contenido === "ficha") && (await ctl(() => globalThis.__numinia.menuVR.cerca.elegida())) === null);
  const eMini1 = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("el panel dibuja el minimapa con tres botones: Volver, Anterior, Siguiente", !!eMini1.mini && eMini1.botones === 3 && eMini1.mini.elegido === null, { mini: eMini1.mini, botones: eMini1.botones });
  const mini1 = await ctl(() => globalThis.__numinia.menuVR.cerca.mini());
  const idB = (await ctl(() => globalThis.__numinia.menuVR.cerca.filas().find((f) => / \(Persona\), /.test(f.texto))?.id)) ?? "";
  paso("sin gesto: el minimapa tiene lo que hay a tu alcance, tú en el centro y el norte arriba", !!mini1 && mini1.gira === false && mini1.yo !== null && mini1.norte.grados === 0 && mini1.puntos.length >= 1 && mini1.puntos.every((p) => !p.elegido), { idB, mini: mini1 && { gira: mini1.gira, yo: mini1.yo, norte: mini1.norte, ids: mini1.puntos.map((p) => p.id) } });
  // the other person may be farther than the map reaches (people are not drawn beyond it): choosing them still shows where they are, pinned to the rim if need be
  paso("sin gesto: elegir a la otra persona la marca en el mapa, dentro del disco", await ctl((id) => { const c = globalThis.__numinia.menuVR.cerca; if (!c.elegir(id)) return false; const m = c.mini(), p = m?.puntos.at(-1), k = m.lado / 2; return !!p && p.id === id && p.elegido && Math.hypot(p.px - k, p.py - k) <= k; }, idB));
  await ctl(() => { const c = globalThis.__numinia.menuVR.cerca; c.elegir(null); c.mapa(true); });
  paso("rayo + gatillo en «Siguiente» elige la cosa más cercana y la marca en el mapa", await pulsarHasta(102, () => globalThis.__numinia.menuVR.cerca.elegida() !== null) && await esperar(() => { const m = globalThis.__numinia.menuVR.cerca.mini(), q = globalThis.__numinia.menuVR.cerca.elegida(); return !!m && !!q && m.puntos.at(-1)?.id === q && m.puntos.at(-1)?.elegido === true && globalThis.__numinia.view.vr.menu.estado().mini?.elegido === q; }, null, 4000));
  paso("rayo + gatillo en «Anterior» sigue eligiendo (da la vuelta a la lista)", await pulsarHasta(101, () => globalThis.__numinia.menuVR.cerca.elegida() !== null));
  await ctl(() => globalThis.__numinia.mapa.minimapa.girar(true));
  const giraOk = await esperar(() => { const m = globalThis.__numinia.menuVR.cerca.mini(); return !!m && m.gira === true && m.yo.ang === 0 && globalThis.__numinia.view.vr.menu.estado().mini?.gira === true; }, null, 4000);
  paso("con «el minimapa gira con la cámara» del ordenador, el del panel gira y tu flecha queda arriba", giraOk, { mini: await ctl(() => { const m = globalThis.__numinia.menuVR.cerca.mini(); return m && { gira: m.gira, yo: m.yo, norte: m.norte }; }) });
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-cercano-mini-gira");
  await ctl(() => globalThis.__numinia.mapa.minimapa.girar(false));
  paso("y vuelve a norte arriba al apagarlo", await esperar(() => { const m = globalThis.__numinia.menuVR.cerca.mini(); return !!m && m.gira === false && m.norte.grados === 0; }, null, 4000));
  await a.waitForTimeout(400); await lienzo("menu", "vr-menu-cercano-mini");
  // the hover of the ray is not the map: look away first (a slow frame loop re-lights the hovered button on every frame), then the panel must be still
  await ctl(() => { const r = globalThis.__numinia.view.vr.rig.position; globalThis.__apuntar({ x: r.x, y: r.y + 60, z: r.z - 5 }); });
  await esperar(() => globalThis.__numinia.view.vr.menu.estado().encima === 0, null, 3000); await a.waitForTimeout(500);
  const quieto0 = await ctl(() => globalThis.__numinia.view.vr.menu.estado().pinturas);
  const muestras = await ctl(async () => { const m = new Set(), enc = new Set(), fi = new Set(), pin = []; for (let i = 0; i < 6; i++) { m.add(JSON.stringify(globalThis.__numinia.menuVR.cerca.mini())); const e = globalThis.__numinia.view.vr.menu.estado(); enc.add(e.encima); fi.add(JSON.stringify(e.filas)); pin.push(e.pinturas); await new Promise((r) => setTimeout(r, 250)); } return { minis: [...m], encima: [...enc], filas: [...fi], pin }; });
  const quieto1 = await ctl(() => globalThis.__numinia.view.vr.menu.estado().pinturas);
  // a still map is not repainted: the map's own numbers are identical in every sample, and the panel repaints at most once in the 1.5 s (a creature of the world may change a word)
  paso("con el mundo quieto el panel no se repinta", muestras.minis.length === 1 && quieto1 - quieto0 <= 1, { quieto0, quieto1, minis: muestras.minis.length, encima: muestras.encima, filas: muestras.filas, pin: muestras.pin, ...(muestras.minis.length > 1 ? { primeros: muestras.minis.slice(0, 2) } : {}) });
  paso("«Volver» (rayo + gatillo) deja el minimapa y vuelve a la lista", await pulsarHasta(100, () => globalThis.__numinia.view.vr.menu.estado().contenido === "lista"));
  paso("sin gesto: mapa(true), paso(1) y volver", await ctl(() => { const c = globalThis.__numinia.menuVR.cerca, v = globalThis.__numinia.view.vr.menu; c.mapa(true); const a1 = v.estado().contenido === "ficha" && c.elegida() === null; c.paso(1); const a2 = c.elegida() !== null && v.estado().mini?.elegido === c.elegida(); c.mapa(false); return a1 && a2 && c.elegida() === null && v.estado().contenido === "lista"; }));
  // J13c: the map's data keeps following the world in VR (only its 2D drawing is stopped): B walks away while A is in VR with the list open, and A's row
  // for B (distance), the minimap's point for B and the painted panel all change; the computer's minimap does not draw (its draw count stays put).
  const entB = await s.b.evaluate(() => globalThis.__numinia.session.entity);
  const distFila = (t) => { const m = /, a (\d+) m/.exec(t ?? ""); return m ? Number(m[1]) : /a menos de 1 m|aquí mismo/.test(t ?? "") ? 0 : null; };
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await a.waitForTimeout(300);
  const antes = await ctl(([q]) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); const mini = n.menuVR.cerca.mini(), id = n.menuVR.cerca.filas().find((f) => / \(Persona\), /.test(f.texto))?.id; const p = mini?.puntos.find((u) => u.id === id);
    return { texto: n.menuVR.cerca.filas().find((f) => f.id === id)?.texto ?? "", y: { x: y.x, z: y.z }, o: o ? { x: o.x, z: o.z } : null, punto: p ? { px: p.px, py: p.py } : null, pinturas: n.view.vr.menu.estado().pinturas, dibujos2D: n.mapa.stats().mini.dibujos, contenido: n.view.vr.menu.estado().contenido }; }, [entB]);
  paso("antes de que B ande: la lista de A está abierta y dice a cuánto está B", antes.contenido === "lista" && distFila(antes.texto) !== null && !!antes.punto && !!antes.o, antes);
  // B walks away from A (the map's own «Ir»: the page feeds the stick over the ground), 7 m further along the line from A through B
  const dx = antes.o.x - antes.y.x, dz = antes.o.z - antes.y.z, n = Math.hypot(dx, dz) || 1, meta = { x: antes.o.x + (dx / n || 1) * 7, z: antes.o.z + (dz / n) * 7 };
  const anda = await s.b.evaluate((m) => globalThis.__numinia.mapa.irAndando({ id: "e2e-meta", nombre: "meta", x: m.x, z: m.z }), meta);
  if (!anda) { // no walking piece in this world: hold the forward key on B instead
    await s.b.keyboard.down("KeyW"); await s.b.waitForTimeout(1500); await s.b.keyboard.up("KeyW");
  }
  const d0 = distFila(antes.texto);
  const cambio = await esperar(([f0, q]) => { const n = globalThis.__numinia, f = n.menuVR.cerca.filas().find((u) => / \(Persona\), /.test(u.texto)); const m = /, a (\d+) m/.exec(f?.texto ?? ""); return !!m && Math.abs(Number(m[1]) - f0) >= 2; }, [d0, entB], 10000);
  const despues = await ctl(([q]) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q), id = n.menuVR.cerca.filas().find((f) => / \(Persona\), /.test(f.texto))?.id, p = n.menuVR.cerca.mini()?.puntos.find((u) => u.id === id);
    return { texto: n.menuVR.cerca.filas().find((f) => f.id === id)?.texto ?? "", real: o ? Math.hypot(y.x - o.x, y.z - o.z) : null, punto: p ? { px: p.px, py: p.py } : null, dibujos2D: n.mapa.stats().mini.dibujos }; }, [entB]);
  paso("B anda mientras A está en VR: la fila de B cambia de distancia y dice la de ahora", cambio && distFila(despues.texto) !== null && despues.real !== null && Math.abs(distFila(despues.texto) - despues.real) <= 2.5, { antes: antes.texto, despues, d0 });
  paso("y el punto de B en el minimapa del panel se movió", !!despues.punto && (despues.punto.px !== antes.punto.px || despues.punto.py !== antes.punto.py), { antes: antes.punto, despues: despues.punto });
  const pintado = await esperar(([t]) => globalThis.__numinia.view.vr.menu.estado().filas.some((f) => f.includes(t.slice(0, t.indexOf(", a ") + 4))) && !globalThis.__numinia.view.vr.menu.estado().filas.includes(t), [antes.texto], 4000);
  const eFin = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("el panel repinta con la fila nueva (y solo porque cambió lo que dice)", pintado && eFin.pinturas > antes.pinturas, { pinturas0: antes.pinturas, pinturas1: eFin.pinturas, filas: eFin.filas });
  paso("el minimapa de 2D no se dibuja en VR (su cuenta de dibujos no se movió)", despues.dibujos2D === antes.dibujos2D, { antes: antes.dibujos2D, despues: despues.dibujos2D });
  // J13d: the data is read only while the VR menu shows a section that uses it. Closed: the reads stop (the map's `vueltas` stays, its `quietas` grows)
  // while B walks on; the first reader afterwards (no gesture: the rows) gets exactly one read first and it is fresh; open on «Lo cercano» the 5 Hz
  // reads are back; on a section without markers («Tú») they stop again.
  const cuentas = () => ctl(() => { const s = globalThis.__numinia.mapa.stats(); return { vueltas: s.vueltas, quietas: s.quietas, msLeer: s.msLeer }; });
  await ctl(() => globalThis.__numinia.view.vr.menu.cerrar());
  paso("se cierra el menú", await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  const q0 = await cuentas(); await a.waitForTimeout(1200); const q1 = await cuentas();
  paso("con el menú cerrado el mapa no lee: sus lecturas no suben y sus miradas quietas sí", q1.vueltas === q0.vueltas && q1.quietas - q0.quietas >= 3, { q0, q1 });
  const pos1 = await ctl(([q]) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); return { y: { x: y.x, z: y.z }, o: o ? { x: o.x, z: o.z } : null }; }, [entB]);
  const ex = pos1.o.x - pos1.y.x, ez = pos1.o.z - pos1.y.z, en = Math.hypot(ex, ez) || 1, meta2 = { x: pos1.o.x + (ex / en || 1) * 6, z: pos1.o.z + (ez / en) * 6 };
  const anda2 = await s.b.evaluate((m) => globalThis.__numinia.mapa.irAndando({ id: "e2e-meta2", nombre: "meta2", x: m.x, z: m.z }), meta2);
  if (!anda2) { await s.b.keyboard.down("KeyW"); await s.b.waitForTimeout(1500); await s.b.keyboard.up("KeyW"); }
  paso("B sigue andando con el menú cerrado", await esperar(([q, x0, z0]) => { const o = globalThis.__numinia.session.remotePositions().find((r) => r.id === q); return !!o && Math.hypot(o.x - x0, o.z - z0) >= 3; }, [entB, pos1.o.x, pos1.o.z], 10000));
  const q2 = await cuentas();
  paso("y aun así el mapa sigue sin leer", q2.vueltas === q1.vueltas, { q1, q2 });
  // one synchronous page turn: the clock cannot run in between, so the read is the first reader's own
  const fresca = await ctl(([q]) => { const n = globalThis.__numinia, v0 = n.mapa.stats().vueltas, f = n.menuVR.cerca.filas().find((u) => / \(Persona\), /.test(u.texto)), v1 = n.mapa.stats().vueltas, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q);
    return { v0, v1, texto: f?.texto ?? "", real: o ? Math.hypot(y.x - o.x, y.z - o.z) : null }; }, [entB]);
  paso("el primer lector tras cerrar provoca una lectura (una) y la fila dice la distancia de ahora", fresca.v1 === fresca.v0 + 1 && distFila(fresca.texto) !== null && fresca.real !== null && Math.abs(distFila(fresca.texto) - fresca.real) <= 2.5, { fresca });
  paso("se abre el menú en «Lo cercano»", (await abrirMenu()) && ((await ctl(() => globalThis.__numinia.view.vr.menu.vista)) === "cercanos" || await pulsarHasta(ID_SECCION(8), () => globalThis.__numinia.view.vr.menu.vista === "cercanos")));
  const q3 = await cuentas(); await a.waitForTimeout(1200); const q4 = await cuentas();
  paso("abierto en «Lo cercano» la lectura de 5 Hz vuelve (y no hay miradas quietas)", q4.vueltas - q3.vueltas >= 3 && q4.quietas === q3.quietas, { q3, q4 });
  await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(10));
  paso("en «Tú» (sin marcadores)", await esperar(() => globalThis.__numinia.view.vr.menu.vista === "tu", null, 4000));
  const q5 = await cuentas(); await a.waitForTimeout(1200); const q6 = await cuentas();
  paso("abierto en una sección sin marcadores el mapa no lee", q6.vueltas - q5.vueltas <= 1 && q6.quietas - q5.quietas >= 3, { q5, q6 });
});
