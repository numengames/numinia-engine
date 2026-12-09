// cerradura — server part (D-042). The server decides everything: who may build (api.puede), whether a code
// matches (store only, never in state; kept as a salted hash, never in clear: ./sello.ts), whether a guest holds the key a lock
// asks for (store, by guest id, I1). Wrong tries in a row count per lock per guest; past INTENTOS_MAX the lock makes the next
// try wait ESPERA_MS (a code lock cannot be brute-forced from the page faster than that, on top of the intent's own rate limit).
// A world saved before the hash kept the code in clear under `c:<id>`: on load each one is sealed once, the old key removed and the
// saved files rewritten, so the world zip no longer carries a plain code.
import { serverPart } from "../../packages/feature/src/index.ts";
import type { ServerApi } from "../../packages/feature/src/index.ts";
import { cerradura, METODOS, CODIGO_MIN, CODIGO_MAX, NOMBRE_MAX, INTENTOS_MAX, ESPERA_MS } from "./feature.ts";
import type { Metodo } from "./feature.ts";
import { coincide, sellar } from "./sello.ts";
import { textoCerradura } from "./textos.ts";
import { encendida } from "../funciones/feature.ts"; // SW1: the world's switch

const ES_CIFRAS = /^[0-9]+$/;
const cortar = (t: string, max: number): string => {
  const s = String(t ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = ""; for (const ch of s) { if (enc.encode(out + ch).length > max - 3) break; out += ch; }
  return out + "…";
};
const esId = (v: unknown) => /^[a-z0-9-]{1,16}$/.test(String(v ?? ""));
const esCodigo = (v: unknown) => { const s = String(v ?? ""); return s.length >= CODIGO_MIN && s.length <= CODIGO_MAX && ES_CIFRAS.test(s); };

/** Store keys: the seal of lock `<id>`'s code, the wrong-try counter of guest `<quien>` on lock `<id>`, and the old clear code (read once, then migrated away). */
export const CLAVE_SELLO = (id: string) => `h:${id}`;
export const CLAVE_FALLOS = (id: string, quien: string) => `i:${id}:${quien}`;
const CLAVE_ANTIGUA = (id: string) => `c:${id}`;

export const crearCerradura = (opts: { /** the WORLD's language (ficha.json `idioma`); omitted = Spanish */ idioma?: string } = {}) => serverPart(cerradura, (api: ServerApi) => {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoCerradura(opts.idioma, clave, vars);
  const quienId = (e: number) => api.who(e)?.id ?? `e${e}`;
  const rechazar = (e: number, motivo: string) => { api.emit("rechazado", { motivo: cortar(motivo, 200) }, { to: e }); return false; };
  // SW1: the world's switch (features/funciones: state «cerradura» { activa, fija }; no entry = on, as before). Off, the server refuses every verb and says how to turn it on.
  const apagada = () => !encendida(api.estadoDe("funciones").get("cerradura"));
  const SI_APAGADA = "Las cerraduras están apagadas en este mundo. Quien construye las enciende en Entorno › Funciones de este mundo › Cerraduras.";
  const puede = (e: number) => api.puede(e, "construir") || rechazar(e, tx("no_construir"));
  const avisar = (e: number) => api.emit("permiso", { construir: api.puede(e, "construir") }, { to: e });
  api.onJoin(avisar);
  api.onIdentify((e) => avisar(e));
  api.listen("roles", "cambio", (m) => { avisar(Number(m.quien)); return true; });

  // A world saved before the hash: seal every clear code once (the seal is kept, the clear key goes) and rewrite the saved files.
  let migradas = 0;
  for (const k of api.store.keys()) {
    if (!k.startsWith("c:")) continue;
    const id = k.slice(2), claro = api.store.get(k);
    if (typeof claro === "string" && esCodigo(claro) && api.store.get(CLAVE_SELLO(id)) === undefined) api.store.set(CLAVE_SELLO(id), sellar(claro));
    api.store.delete(k); migradas++;
  }
  if (migradas) { api.store.purge?.(); api.log(`${migradas} código(s) guardados en claro pasan a guardarse con sal y huella; los ficheros de datos se reescriben`); }

  const tieneLlave = (e: number, llave: string): boolean => !!api.store.get(`k:${quienId(e)}:${llave}`);

  const esperaHasta = new Map<string, number>(); // `${idCerradura}:${quienId}` -> tick hasta el que hay que esperar
  const fallosClave = (id: string, e: number) => `${id}:${quienId(e)}`;

  api.on("abrir", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    const id = String(m.id ?? "");
    const c = api.state.get(id);
    if (!c) return rechazar(e, tx("no_hay", { id }));
    if (c.abierta) return rechazar(e, tx("ya_abierta"));
    const fc = fallosClave(id, e), contador = CLAVE_FALLOS(id, quienId(e));
    const esperaFin = esperaHasta.get(fc);
    if (esperaFin !== undefined && api.tick() < esperaFin) return rechazar(e, tx("espera"));
    let abre: boolean;
    if (c.metodo === "llave") {
      abre = tieneLlave(e, String(c.llave));
    } else {
      const codigo = String(m.codigo ?? "");
      if (!esCodigo(codigo)) return rechazar(e, tx("codigo_forma", { min: CODIGO_MIN, max: CODIGO_MAX }));
      abre = coincide(codigo, api.store.get(CLAVE_SELLO(id)));
    }
    if (!abre) {
      const n = Number(api.store.get(contador) ?? 0) + 1;
      api.store.set(contador, n);
      if (n >= INTENTOS_MAX) { esperaHasta.set(fc, api.tick() + Math.ceil(ESPERA_MS / 50)); api.store.set(contador, 0); }
      return rechazar(e, c.metodo === "llave" ? tx("llave_no") : tx("codigo_no"));
    }
    api.store.set(contador, 0);
    api.state.set(id, { ...c, abierta: true }, { at: { x: Number(c.x), z: Number(c.z) } });
    api.emit("abierta", { id, evento: String(c.evento ?? ""), x: Number(c.x), z: Number(c.z) }, { to: e });
  });

  api.on("poner", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const id = String(m.id ?? "");
    if (!esId(id)) return rechazar(e, tx("id_forma"));
    const metodo = String(m.metodo ?? "") as Metodo;
    if (!(METODOS as readonly string[]).includes(metodo)) return rechazar(e, tx("metodo_forma", { a: METODOS[0], b: METODOS[1] }));
    const nombre = cortar(String(m.nombre ?? "Cerradura"), NOMBRE_MAX) || "Cerradura";
    const evento = String(m.evento ?? "");
    if (evento && !/^[a-z0-9_-]{1,32}$/.test(evento)) return rechazar(e, tx("evento_forma"));
    let sello = "";
    if (metodo === "codigo") {
      const codigo = String(m.codigo ?? "");
      if (!esCodigo(codigo)) return rechazar(e, tx("codigo_forma_poner", { min: CODIGO_MIN, max: CODIGO_MAX }));
      sello = sellar(codigo); // a fresh salt for every placement
    } else if (!esId(m.llave)) return rechazar(e, tx("llave_forma"));
    const ok = api.state.set(id, { metodo, llave: metodo === "llave" ? String(m.llave ?? "") : "", abierta: false, nombre, x: Number(m.x), y: Number(m.y ?? 0), z: Number(m.z), evento }, { at: { x: Number(m.x), z: Number(m.z) } });
    if (!ok) return rechazar(e, tx("no_cabe"));
    if (metodo === "codigo") api.store.set(CLAVE_SELLO(id), sello); else api.store.delete(CLAVE_SELLO(id));
    api.store.delete(CLAVE_ANTIGUA(id));
    api.emit("hecho", { id, accion: "poner" }, { to: e });
  });

  api.on("quitar", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const id = String(m.id ?? "");
    if (!api.state.get(id)) return rechazar(e, tx("no_hay", { id }));
    api.state.delete(id);
    api.store.delete(CLAVE_SELLO(id));
    api.store.delete(CLAVE_ANTIGUA(id));
    api.emit("hecho", { id, accion: "quitar" }, { to: e });
  });

  api.on("dar", (e, m) => {
    if (apagada()) return rechazar(e, SI_APAGADA);
    if (!puede(e)) return;
    const llave = String(m.llave ?? "");
    if (!esId(llave)) return rechazar(e, tx("llave_forma"));
    api.store.set(`k:${quienId(e)}:${llave}`, true);
    api.emit("tuLlave", { llave }, { to: e });
  });
});

export default crearCerradura();
