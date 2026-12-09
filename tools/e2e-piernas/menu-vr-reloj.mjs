// e2e leg rediseño v2 story E, part 2 of 4 (the wrist watch; the others: menu-vr, menu-vr-chat, menu-vr-cerca; set-up in tools/e2e-menu-vr-comun.mjs).
// Page A alone enters VR with IWER (Quest 3): turning the wrist shows the watch and lowering it hides it; v11: with the arm stretched out in front
// (0,71 m) the watch does not come out, at the height where a real watch is read (52° under the gaze) it does; Y on the left controller opens and
// closes the same menu; leaving VR keeps «ya lo vio» on the device and the second time on it no notice shows. Not a Quest: IWER only. Env: BASE,
// SERVER_HTTP (tools/auto.sh e2e); CANVAS=<dir> also writes the watch's canvas there (vr-reloj-bajo.png).
import { correr } from "../e2e-menu-vr-comun.mjs";

await correr("MENU-VR-RELOJ", { conB: false }, async (s) => {
  const { a, paso, ctl, esperar, boton, lienzo } = s;
  await s.entrarVR();
  paso("con la muñeca bajada no hay reloj", !(await ctl(() => globalThis.__numinia.view.vr.reloj.visible)));
  await ctl(() => globalThis.__mirarMuneca());
  paso("girar la muñeca hacia ti enseña el reloj", await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 4000), { reloj: await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico()) });
  await ctl(() => globalThis.__bajarMuneca());
  paso("bajar la muñeca esconde el reloj", await esperar(() => !globalThis.__numinia.view.vr.reloj.visible, null, 4000));
  // v11: the watch comes out at the height where a real watch is read (52° under the gaze, was outside the 45° cone), and not with the arm stretched out
  paso("v11: con el brazo estirado delante (0,71 m) no sale el reloj", (await ctl(() => globalThis.__brazoEstirado()), await a.waitForTimeout(1500), !(await ctl(() => globalThis.__numinia.view.vr.reloj.visible))), { reloj: await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico()) });
  await ctl(() => globalThis.__bajarMuneca()); await a.waitForTimeout(600);
  await ctl(() => globalThis.__relojNatural());
  const natural = await esperar(() => globalThis.__numinia.view.vr.reloj.visible, null, 4000);
  const dn = await ctl(() => globalThis.__numinia.view.vr.reloj.diagnostico());
  paso("v11: con la muñeca a la altura de un reloj de verdad (~52° bajo la mirada, ~0,29 m bajo los ojos) sale el reloj", natural && dn.medida && dn.medida.angulo > 46 && dn.medida.angulo < 55, { reloj: dn });
  await a.waitForTimeout(400); await lienzo("reloj", "vr-reloj-bajo");
  await ctl(() => globalThis.__bajarMuneca());
  paso("v11: y bajar la muñeca lo vuelve a esconder", await esperar(() => !globalThis.__numinia.view.vr.reloj.visible, null, 4000));
  // v1: Y on the left controller opens and closes the same menu (the wrist is not the only way in with controllers)
  await boton("left", "y-button", 1); await a.waitForTimeout(500); await boton("left", "y-button", 0); await a.waitForTimeout(500);
  paso("Y (mando izquierdo) abre el mismo menú", await esperar(() => globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  await boton("left", "y-button", 1); await a.waitForTimeout(500); await boton("left", "y-button", 0); await a.waitForTimeout(500);
  paso("Y otra vez lo cierra", await esperar(() => !globalThis.__numinia.view.vr.menu.abierto, null, 3000));
  await ctl(() => globalThis.__numinia.view.vr.exit());
  paso("sale de VR", await esperar(() => !globalThis.__numinia.view.vr.active, null, 8000));
  // v1: the second time on the same device there is no notice (the page keeps `numinia.vr.avisoMuneca` in localStorage)
  paso("el aparato recuerda que ya lo vio", await ctl(() => localStorage.getItem("numinia.vr.avisoMuneca")) === "1");
  await ctl(() => document.getElementById("vr").click());
  paso("entra en VR otra vez", await esperar(() => globalThis.__numinia.view.vr.active, null, 15000));
  await a.waitForTimeout(3500); // longer than the notice's calm wait (1.5 s)
  const av2 = await ctl(() => globalThis.__numinia.view.vr.aviso.diagnostico());
  paso("la segunda vez no sale el aviso", !av2.visible && av2.fase === "hecho" && av2.vistas === 1, { aviso: av2 });
  await ctl(() => globalThis.__numinia.view.vr.exit());
  await esperar(() => !globalThis.__numinia.view.vr.active, null, 8000);
});
