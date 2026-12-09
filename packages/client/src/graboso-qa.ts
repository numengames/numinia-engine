// graboso-qa: in a QA session (the server allows QA mode AND the page has it on), a clip the Graboso keeps is also sent to the server,
// which keeps it in the world's sessions folder (packages/server/src/clips-qa.ts, POST /qa/clip). The tester still presses «Grabar»
// in the world: nothing records by itself. No DOM here: fetch, the ticket and the words are injected, so node --test drives it.
import { tx } from "./idioma.ts";

export type ResultadoClipQA = { ok: true; fichero: string; bytes: number } | { ok: false; error: string };
export type OpcionesSubirClipQA = {
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: Blob }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  billete: string | null;   // the guest token the page keeps
  base?: string;            // "" = same origin
};

/** Send one clip. Never throws: the answer says whether the server kept it and, when not, why (said to the tester in their language). */
export async function subirClipQA(clip: { blob: Blob; tipo: string; duracionS: number }, o: OpcionesSubirClipQA): Promise<ResultadoClipQA> {
  if (!o.billete) return { ok: false, error: tx("I don't know who you are yet", "aún no sé quién eres") };
  const tipo = clip.tipo.split(";")[0] || clip.blob.type || "video/webm";
  try {
    const r = await o.fetch(`${o.base ?? ""}/qa/clip`, { method: "POST", headers: { authorization: `Bearer ${o.billete}`, "content-type": tipo, "x-clip-segundos": String(Math.round(clip.duracionS * 10) / 10) }, body: clip.blob });
    const j = (await r.json().catch(() => ({}))) as { fichero?: unknown; bytes?: unknown; error?: unknown };
    if (r.ok && typeof j.fichero === "string") return { ok: true, fichero: j.fichero, bytes: typeof j.bytes === "number" ? j.bytes : clip.blob.size };
    return { ok: false, error: typeof j.error === "string" ? j.error : `HTTP ${r.status}` };
  } catch (e) { return { ok: false, error: String((e as Error)?.message ?? e) }; }
}

/** The line the tester hears (aria-live) once the upload ends. */
export const avisoClipQA = (r: ResultadoClipQA): string => r.ok
  ? tx("Clip saved in the QA session.", "Clip guardado en la sesión de QA.")
  : tx(`The clip could not be saved in the QA session (${r.error}); you can still download it.`, `El clip no se pudo guardar en la sesión de QA (${r.error}); aún puedes descargarlo.`); // i18n-ok: composed from translated parts
