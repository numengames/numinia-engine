// e2e leg rediseño v2 story E (the VR wrist watch and menu, maquetas p6/p7), part 1 of 4: page A enters VR with IWER (Quest 3); the first time on the
// device a notice says where the menu is; a dialogue steps the help card aside; the left controller is turned so the back of the wrist faces the
// eyes (the head pitched down to look at it) → the watch shows with «Menú» and its buttons; the right controller's ray on «Menú» + a trigger press
// opens the menu panel in front of you at ~0.5 m (within reach of a fingertip) with the computer's nine sections; the ray on «Gente» changes
// section; «Ir a su lado» puts you next to the other person; B closes the menu; «Construir» (a guest without the role is told to come in with
// their name; with it, the builder's hands turn on and off). Not a Quest: IWER only. Env: BASE, SERVER_HTTP (tools/auto.sh e2e); CANVAS=<dir>
// also writes the watch's and the menu's canvases there (vr-aviso.png, vr-reloj.png, vr-menu-<section>.png) — IWER draws the scene poorly, so the
// pictures are the canvases themselves.
// The rest of the old single leg (it no longer fitted the battery's 120 s cap) lives in its siblings; the set-up is in tools/e2e-menu-vr-comun.mjs:
// menu-vr-reloj (v11 watch poses, Y, leaving and re-entering VR), menu-vr-chat (v7 Chat, J3c keyboard and dictation), menu-vr-cerca (J13a/J13b
// «Lo cercano» and the minimap).
import { mkdirSync, writeFileSync } from "node:fs";
import { correr, ID_SECCION } from "../e2e-menu-vr-comun.mjs";

await correr("MENU-VR", { conB: true }, async (s) => {
  const { a, b, paso, ctl, esperar, lienzo, pulsarZona, gatillo, abrirMenu, CANVAS } = s;
  // v1: the FIRST time on this device a notice says where the menu is (and says so in the page's language, Spanish here)
  await s.entrarVR(async () => {
    const verAviso = await esperar(() => globalThis.__numinia.view.vr.aviso.visible, null, 12000);
    const av = await ctl(() => globalThis.__numinia.view.vr.aviso.diagnostico());
    paso("la primera vez sale el aviso «Gira la muñeca…»", verAviso && /Gira la muñeca y mírate el reloj/.test(av.texto), { aviso: av });
    if (CANVAS) { mkdirSync(CANVAS, { recursive: true }); writeFileSync(`${CANVAS}/vr-aviso.png`, Buffer.from((await ctl(() => globalThis.__numinia.view.vr.aviso.lienzo.toDataURL("image/png"))).split(",")[1], "base64")); }
  });
  // t_166720f3: a dialogue opens with the help card in front → the card steps aside; Y does not open the menu over it
  paso("la ayuda de mandos está delante al entrar", (await ctl(() => globalThis.__numinia.view.vr.estadoPaneles())).panel === true);
  await ctl(() => globalThis.__numinia.view.vr.dialogo({ nombre: "Prueba", texto: "Una frase de prueba.", opciones: ["Sí", "No"] }));
  await a.waitForTimeout(300);
  const conDialogo = await ctl(() => { const v = globalThis.__numinia.view.vr; return { dialogo: v.estadoPaneles().dialogo, ayuda: v.estadoPaneles().panel, menu: v.menu.abierto }; });
  paso("un diálogo deja la ayuda escondida y solo el diálogo delante", conDialogo.dialogo === true && conDialogo.ayuda === false && conDialogo.menu === false, { conDialogo });
  await s.boton("left", "y-button", 1); await a.waitForTimeout(120); await s.boton("left", "y-button", 0); await a.waitForTimeout(300);
  paso("con el diálogo abierto, Y no abre el menú encima", (await ctl(() => globalThis.__numinia.view.vr.menu.abierto)) === false);
  await ctl(() => globalThis.__numinia.view.vr.dialogo(null)); await a.waitForTimeout(200);
  paso("sin diálogo, la ayuda sigue escondida (vuelve al entrar, no al hablar)", (await ctl(() => globalThis.__numinia.view.vr.estadoPaneles())).panel === false);
  paso("con la muñeca bajada no hay reloj", !(await ctl(() => globalThis.__numinia.view.vr.reloj.visible)));
  // 1. turn the wrist towards you: the watch shows (after ABRIR.ms, 300 ms)
  await ctl(() => globalThis.__mirarMuneca());
  const visto = await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 4000);
  paso("girar la muñeca hacia ti enseña el reloj", visto, { reloj: await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico()) });
  const diag = await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico());
  paso("el reloj tiene Menú, micro, cámara y avisos", ["menu", "micro", "camara", "avisos"].every((x) => diag.botones.includes(x)), { botones: diag.botones });
  await a.waitForTimeout(400); await lienzo("reloj", "vr-reloj");
  // 2. the right ray on «Menú» + trigger: the menu opens in front of you, with its sections
  const menuEn = await ctl(() => globalThis.__numinia.view.vr.reloj.botonMundo("menu"));
  await ctl((w) => globalThis.__apuntar(w), menuEn); await a.waitForTimeout(250);
  await gatillo();
  const abierto = await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 3000);
  const e = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("rayo + gatillo en «Menú» abre el panel", abierto, { reloj: await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico()), e });
  // the names the computer's bar and the phone's «…» menu show, read from the live page (one list: menu-secciones.ts)
  const delOrdenador = await ctl(() => ["hud-personaje-abrir", "gente-abrir", "inventario-abrir", "misiones", "minimapa-abrir", "construir", "ajustes-abrir", "chat-boton", "cercanos-abrir"].map((id) => (document.getElementById(id)?.getAttribute("aria-label") || document.getElementById(id)?.textContent || "").replace(/\s*\(.\)\s*$/, "").replace(/\s*·.*$/, "").trim()));
  paso("el panel tiene las 7 secciones del ordenador, Chat y Lo cercano", e.secciones.map((x) => x.nombre).join("·") === "Tú·Gente·Bolsa·Aventuras·Dónde estoy·Construir·Ajustes·Chat·Lo cercano", { secciones: e.secciones });
  paso("y se llaman igual que los botones de la página (PC)", e.secciones.every((x, i) => delOrdenador[i].startsWith(x.nombre)), { vr: e.secciones.map((x) => x.nombre), pc: delOrdenador });
  paso("el panel está a ~0,5 m (al alcance del dedo) y empieza en «Tú»", Math.abs(e.diagnostico.distanciaM - 0.5) < 0.15 && e.vista === "tu", { diag: e.diagnostico, vista: e.vista });
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-tu");
  // 3. the ray on «Gente» + trigger changes section
  await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(100);
  const genteEn = await ctl((id) => globalThis.__numinia.view.vr.menu.zonaMundo(id), ID_SECCION(1));
  await ctl((w) => globalThis.__apuntar(w), genteEn); await a.waitForTimeout(250);
  await gatillo();
  paso("rayo + gatillo en «Gente» cambia de sección", await esperar(() => globalThis.__numinia.view.vr.menu.vista === "gente", null, 3000), { vista: await ctl(() => globalThis.__numinia.view.vr.menu.vista) });
  const genteOk = await esperar((n) => globalThis.__numinia.view.vr.menu.estado().filas.includes(n), s.nombreB, 5000);
  const eg = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("«Gente» lista a quien está aquí, con «Ir a su lado»", genteOk && eg.botones >= 1, { filas: eg.filas, botones: eg.botones, nombreB: s.nombreB });
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-gente");
  // 3a. an AI in «Gente» reads as on the computer: after the people, robot icon, «IA · Activa · distance», «Ir hacia ella», and the title counts it
  //     (the page's AI card is stubbed for B: a real AI needs a signed world pass, see the e2e-agente-ia reference)
  const entB0 = await b.evaluate(() => globalThis.__numinia.session.entity);
  await ctl((q) => { const n = globalThis.__numinia; globalThis.__iaDe = n.ia.de; n.ia.de = (x) => (x === q ? { estado: "activa", responde: { comunidad: "La Torre", nombre: "Ana" }, puede: { construir: false }, atenta: false, tamano: "desconocido" } : null); n.view.vr.menu.pintar(); }, entB0);
  await a.waitForTimeout(300);
  const gia = await ctl(() => globalThis.__numinia.menuVR.contenido("gente"));
  paso("«Gente» pone a una IA con «IA · Activa», su icono y «Ir hacia ella», y la cuenta en el título", /IA$/.test(gia.titulo) && gia.filas.length >= 1 && gia.filas[0].icono === "robot" && /^IA · Activa/.test(gia.filas[0].detalle) && !/Tamaño/.test(gia.filas[0].detalle) && gia.filas[0].botones[0].texto === "Ir hacia ella" && !/ · IA$/.test(gia.filas[0].texto), { titulo: gia.titulo, fila: gia.filas[0] && { texto: gia.filas[0].texto, detalle: gia.filas[0].detalle, icono: gia.filas[0].icono, boton: gia.filas[0].botones[0].texto } });
  await lienzo("menu", "vr-menu-gente-ia");
  await ctl(() => { const n = globalThis.__numinia; n.ia.de = globalThis.__iaDe; n.view.vr.menu.pintar(); }); await a.waitForTimeout(200);
  if (CANVAS) for (const [i, nombre] of [[2, "bolsa"], [3, "misiones"], [4, "mapa"], [6, "ajustes"]]) {
    await ctl(([i]) => globalThis.__numinia.view.vr.menu.pulsar(10 + i), [i]); await a.waitForTimeout(300); await lienzo("menu", `vr-menu-${nombre}`);
  }
  // 3b. «Ir a su lado» from Gente (ray + trigger on the row's button) puts you next to B and folds the menu
  await ctl(() => globalThis.__numinia.view.vr.menu.pulsar(10 + 1)); await a.waitForTimeout(300); // back to «Gente» (the captures above moved on)
  const entB = await b.evaluate(() => globalThis.__numinia.session.entity);
  const lejos = await a.evaluate((q) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); return o ? Math.hypot(y.x - o.x, y.z - o.z) : null; }, entB);
  paso("pulsar «Ir a su lado» con el rayo", await pulsarZona(100));
  const junto = await esperar(([q]) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); return !!o && Math.hypot(y.x - o.x, y.z - o.z) <= 3.5; }, [entB], 10000);
  const cerca = await a.evaluate((q) => { const n = globalThis.__numinia, y = n.session.selfPosition(1), o = n.session.remotePositions().find((r) => r.id === q); return o ? Math.hypot(y.x - o.x, y.z - o.z) : null; }, entB);
  paso("«Ir a su lado» desde Gente te deja junto a la otra persona", junto, { antes: lejos, despues: cerca });
  paso("y el menú se pliega", await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  // 4. B on the right controller closes the menu
  paso("se vuelve a abrir el menú", await abrirMenu());
  await s.boton("right", "b-button", 1); await a.waitForTimeout(120); await s.boton("right", "b-button", 0);
  paso("B cierra el menú", await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  // 5. «Construir»: a guest without the role is told to come in with their name; with the role it turns the builder's hands on
  paso("se vuelve a abrir el menú otra vez", await abrirMenu());
  paso("rayo + gatillo en «Construir» cambia de sección", (await pulsarZona(ID_SECCION(5))) && await esperar(() => globalThis.__numinia.view.vr.menu.vista === "construir", null, 3000));
  paso("«Construir» no está apagado para quien puede", (await ctl(() => globalThis.__numinia.view.vr.menu.estado())).secciones[5].activa === true);
  paso("sin construir aún", (await ctl(() => globalThis.__numinia.constructorVR.activo())) === false);
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-construir");
  const quien = await ctl(() => globalThis.__numinia.session.who);
  const puedeAntes = await ctl(() => globalThis.__numinia.constructor.estado.puede);
  await ctl(() => { globalThis.__puedeReal = globalThis.__numinia.constructor.estado.puede; globalThis.__numinia.constructor.estado.puede = false; });
  const negado = await ctl(() => globalThis.__numinia.menuVR.contenido("construir"));
  const invitado = /^Invitado [0-9A-Z]{4}$/.test(quien.nombre);
  paso("sin permiso, un invitado lee «Entra con tu nombre para construir»", invitado ? negado.vacio === "Entra con tu nombre para construir" : /permiso/.test(negado.vacio), { vacio: negado.vacio, nombre: quien.nombre });
  await ctl(() => globalThis.__numinia.view.vr.menu.pintar()); await a.waitForTimeout(200); await lienzo("menu", "vr-menu-construir-sin-permiso");
  await ctl(() => { globalThis.__numinia.constructor.estado.puede = globalThis.__puedeReal; globalThis.__numinia.view.vr.menu.pintar(); });
  paso("el permiso vuelve", (await ctl(() => globalThis.__numinia.constructor.estado.puede)) === puedeAntes);
  // 5b. «Construir → Empezar» enters the builder's mode (and folds the menu); «Dejar de construir» leaves it
  paso("pulsar «Empezar» con el rayo", await pulsarZona(100));
  paso("«Construir» entra en el modo construir de VR", await esperar(() => globalThis.__numinia.constructorVR.activo(), null, 3000), { activo: await ctl(() => globalThis.__numinia.constructorVR.activo()) });
  paso("y el menú se pliega", await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  paso("se abre otra vez y ofrece «Dejar de construir»", (await abrirMenu()) && (await pulsarZona(ID_SECCION(5))) && (await ctl(() => globalThis.__numinia.menuVR.contenido("construir"))).filas[0].botones[0].texto === "Dejar de construir");
  paso("«Dejar de construir» sale del modo", (await pulsarZona(100)) && await esperar(() => !globalThis.__numinia.constructorVR.activo(), null, 3000));
});
