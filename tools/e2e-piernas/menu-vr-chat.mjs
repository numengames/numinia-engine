// e2e leg rediseño v2 story E, part 3 of 4 (the chat row; the others: menu-vr, menu-vr-reloj, menu-vr-cerca; set-up in tools/e2e-menu-vr-comun.mjs).
// v7 «Chat»: page A enters VR with IWER (Quest 3), page B is someone else here. The panel's eighth row lists the last lines and six quick phrases;
// ray + trigger on «Gracias» says it near and page B receives it; the page's chat client keeps its pace (a burst of presses is not all sent and
// the refused one says why). J3c: the entry row — «Teclado» opens the chat box with focus and what is typed goes out through the same chat;
// «Dictar» listens (a stand-in recogniser answers), the heard line waits for «Enviar». Not a Quest: IWER only. Env: BASE, SERVER_HTTP
// (tools/auto.sh e2e); CANVAS=<dir> also writes the menu's canvas there (vr-menu-chat*.png).
import { correr, ID_SECCION } from "../e2e-menu-vr-comun.mjs";

await correr("MENU-VR-CHAT", { conB: true }, async (s) => {
  const { a, b, paso, ctl, esperar, lienzo, pulsarZona, abrirMenu } = s;
  await s.entrarVR();
  paso("se abre el menú con el reloj", await abrirMenu());
  // «near» chat is heard within a few metres: go next to B first, as in the old single leg
  await s.irJuntoAB();
  // the eighth row lists the last lines and six quick phrases; ray + trigger on «Gracias» says it near (B is next to A now)
  // and page B receives it. The page's chat client keeps its pace (1 s): a second press right away is refused with a note.
  const FRASES = ["¡Hola!", "Sí", "No", "Gracias", "Ven aquí", "Un momento"];
  paso("rayo + gatillo en «Chat» cambia de sección", (await pulsarZona(ID_SECCION(7))) && await esperar(() => globalThis.__numinia.view.vr.menu.vista === "chat", null, 3000));
  const ec = await ctl(() => globalThis.__numinia.view.vr.menu.estado());
  paso("«Chat» pone seis frases rápidas y la fila de escribir (teclado y dictado: lo que el navegador puede) como botones", ec.contenido === "chat" && ec.botones === 8, { contenido: ec.contenido, botones: ec.botones });
  const formasVR = await ctl(() => globalThis.__numinia.escribirVR.formas());
  paso("el teclado y el dictado se ofrecen por capacidad (J3c)", JSON.stringify(formasVR) === JSON.stringify(["teclado", "dictado"]), { formasVR });
  const frases = await ctl(() => globalThis.__numinia.menuVR.contenido("chat").frases.map((f) => f.texto));
  paso("y son las del encargo", JSON.stringify(frases) === JSON.stringify(FRASES), { frases });
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-chat-vacio");
  const antesB = await b.evaluate(() => globalThis.__numinia.chat.lineas.length);
  paso("pulsar «Gracias» con el rayo", await pulsarZona(100 + 3));
  const llega = await b.waitForFunction(() => globalThis.__numinia.chat.lineas.some((l) => l.texto === "Gracias"), null, { timeout: 8000 }).then(() => true, () => false);
  const lineaB = await b.evaluate(() => globalThis.__numinia.chat.lineas.filter((l) => l.texto === "Gracias").map((l) => ({ tipo: l.tipo, nombre: l.nombre, tuyo: l.tuyo })));
  paso("la otra página recibe «Gracias» por el chat de siempre", llega && lineaB.length === 1 && lineaB[0].tipo === "cerca" && lineaB[0].tuyo === false, { antesB, lineaB });
  paso("y A lo lee en su Chat del menú como «Tú: Gracias»", await esperar(() => globalThis.__numinia.view.vr.menu.estado().filas.includes("Tú: Gracias"), null, 4000), { filas: (await ctl(() => globalThis.__numinia.view.vr.menu.estado())).filas });
  // the answer comes back: B says something, A reads it in the list
  await b.evaluate(() => globalThis.__numinia.chat.decir("De nada"));
  paso("A lee lo que dice B", await esperar(() => globalThis.__numinia.view.vr.menu.estado().filas.some((f) => /: De nada$/.test(f)), null, 6000), { filas: (await ctl(() => globalThis.__numinia.view.vr.menu.estado())).filas });
  await a.waitForTimeout(400); await lienzo("menu", "vr-menu-chat");
  // a burst of presses: the page's chat client keeps its pace (burst of 3, then one a second); the rest are refused with a note
  // («Vas muy deprisa…») and nothing more is sent. Pressed in one go through the panel's own press (a ray takes ~0.5 s each).
  const antesRitmo = await b.evaluate(() => globalThis.__numinia.chat.lineas.length);
  await a.waitForTimeout(3500); // let the pace refill
  await ctl(() => { const v = globalThis.__numinia.view.vr, n0 = v.nota.bind(v); globalThis.__notas = []; v.nota = (t) => { globalThis.__notas.push(t); n0(t); }; for (let k = 0; k < 8; k++) v.menu.pulsar(100); });
  await a.waitForTimeout(1500);
  const nuevas = await b.evaluate((n) => globalThis.__numinia.chat.lineas.slice(n).map((l) => l.texto), antesRitmo);
  const notas = await ctl(() => globalThis.__notas);
  paso("ocho pulsaciones seguidas: no salen todas (el ritmo de la página) y la rechazada dice por qué", nuevas.length >= 1 && nuevas.length < 8 && notas.some((t) => /deprisa/.test(t)), { enviadas: nuevas.length, notas });
  await a.waitForTimeout(300); await lienzo("menu", "vr-menu-chat-lleno");
  // J3c: the entry row. «Teclado» (ray + trigger) opens the chat box with focus, as the system keyboard would; what is typed + Enter goes
  // out through the same chat as the computer's and B reads it. The panel offers closing the keyboard meanwhile.
  await a.waitForTimeout(3500); // the pace refills
  paso("pulsar «Teclado» con el rayo", await pulsarZona(100 + 6));
  paso("la caja del chat se abre con el foco (el teclado del sistema escribe en ella)", await esperar(() => !document.getElementById("chat-form").hidden && document.activeElement?.id === "chat-texto", null, 3000));
  paso("mientras escribes, el panel ofrece cerrar el teclado", await esperar(() => globalThis.__numinia.escribirVR.vista().botones.map((x) => x.id).join() === "cancelar,dictar", null, 3000));
  await a.keyboard.insertText("Hola desde VR"); await a.keyboard.press("Enter"); // one input event, not thirteen key presses (each one waits for a slow frame)
  const llegaTeclado = await b.waitForFunction(() => globalThis.__numinia.chat.lineas.some((l) => l.texto === "Hola desde VR"), null, { timeout: 8000 }).then(() => true, () => false);
  paso("B recibe lo escrito con el teclado por el chat de siempre", llegaTeclado);
  paso("y la caja se cierra sola", await esperar(() => document.getElementById("chat-form").hidden && !globalThis.__numinia.escribirVR.vista().botones.some((x) => x.id === "cancelar"), null, 3000));
  // dictation: «Dictar» listens (a stand-in recogniser answers), the heard line waits for «Enviar» — nothing is sent by itself
  await a.waitForTimeout(3500);
  paso("pulsar «Dictar» con el rayo", await pulsarZona(100 + 7));
  paso("lo oído espera: «Enviar» y «Repetir»", await esperar(() => globalThis.__numinia.escribirVR.estado().fase === "revisar" && globalThis.__numinia.escribirVR.vista().botones.map((x) => x.id).join() === "enviar,repetir", null, 4000), { estado: await ctl(() => globalThis.__numinia.escribirVR.estado()) });
  await a.waitForTimeout(500); await lienzo("menu", "vr-menu-chat-dictado");
  const sinEnviar = await b.evaluate(() => globalThis.__numinia.chat.lineas.some((l) => l.texto === "Dictado de prueba"));
  paso("hasta pulsar «Enviar» no sale nada", sinEnviar === false);
  paso("pulsar «Enviar» con el rayo", await pulsarZona(100 + 6));
  const llegaDictado = await b.waitForFunction(() => globalThis.__numinia.chat.lineas.some((l) => l.texto === "Dictado de prueba"), null, { timeout: 8000 }).then(() => true, () => false);
  paso("B recibe lo dictado por el chat de siempre", llegaDictado);
  paso("y el panel vuelve a «Teclado» y «Dictar»", await esperar(() => globalThis.__numinia.escribirVR.vista().botones.map((x) => x.id).join() === "teclado,dictar", null, 3000));
});
