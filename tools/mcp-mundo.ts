// mcp-mundo (ADR-080): the bridge an outside agent (Hermes, or any MCP client) runs next to itself to be inside one
// world. MCP over stdio (newline-delimited JSON-RPC on stdin/stdout; logs on stderr only). No npm dependency.
//   MUNDO_URL=ws://127.0.0.1:8790 AGENTE_ID=hermes-pablo AGENTE_CLAVE=~/.numinia/agentes/hermes-pablo.clave node tools/mcp-mundo.ts
//   (or --url, --id, --clave). The key file comes from `node tools/agente.ts nuevo <id>`; the world must list its public
//   key (an owner types the /agente añadir line in the world's chat). How to add it to Hermes: packages/agent/README.md.
//   ORGANIZATION MODE (an AI of a numinia.com organization; ia-organizacion): add NUMINIA_URL=https://numinia.com AGENTE_ORG=<org id>
//   (and AGENTE_MUNDO=<the world's id in numinia.com> if the world's /status does not say it). AGENTE_ID is then the agent's id in the
//   organization and AGENTE_CLAVE its private key; no /agente añadir is needed: numinia.com hands it a pass every ~8 minutes
//   (POST /api/agents/pass), and if the AI is switched off there the bridge says so on stderr and leaves the world.
//   TOKEN WAY (easiest; the panel «Agentes» shows the token once): AGENTE_TOKEN=ntk_… (or --token) instead of AGENTE_CLAVE; the bridge
//   then asks for the pass with `Authorization: Bearer <token>` and never prints it. Both set = error. A 401 = token wrong or
//   renewed: the bridge says so on stderr and stops (final).
//   CARD ANSWERS (optional): AGENTE_TARJETA=<agents/<id>/OPERATOR.md, or the numinia-archive folder> (or --tarjeta). A person typing `/<id> hello` in the world
//   chat is answered with one line from that card while the agent's brain is not listening (read-only; no model). Any agent with a card, any world.
//   VOICE (optional, IA2): AGENTE_VOZ_CMD="<command>" (or --voz-cmd "<command>") gives the AI a real voice: the tool `hablar` writes the line in the chat
//   (as `decir` does) AND says it so that people within 30 m hear it. The command is YOUR text-to-speech program: it is run through the shell,
//   reads the plain text on stdin and writes on stdout raw s16le PCM at 16 kHz mono, or a WAV (16-bit or float32; 8 kHz or a multiple of 16 kHz is
//   converted; any other rate is refused with a message). Example:  --voz-cmd "my-tts --raw --rate 16000" (any program you installed; none is shipped). Without it `hablar` still works as `decir` and says it has no voice. At most 20 s per call, 30 s for the command.
//   MOTOR_BIBLIOTECA = what it may place (default: this engine's features/objetos/biblioteca.json).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { clavePrivada, firmarBillete } from "../packages/agent/src/llave.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import { INSTRUCCIONES, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { FORMA_TOKEN, pedirPaseToken } from "../packages/agent/src/pase-org.ts";
import { pedirPaseHttp } from "../packages/agent/src/pase-org-clave.ts";
import { vozDeComando } from "../packages/agent/src/voz-cmd.ts";
import type { Modelo3D } from "../packages/agent/src/obra.ts";
import { infoMotor } from "../packages/server/src/version.ts";

const args = process.argv.slice(2);
const opcion = (k: string): string | undefined => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const log = (l: string) => process.stderr.write(`${l}\n`); // stdout is the protocol's: nothing else is ever written there
const url = opcion("--url") ?? process.env.MUNDO_URL ?? "";
const id = opcion("--id") ?? process.env.AGENTE_ID ?? "";
const ruta = (opcion("--clave") ?? process.env.AGENTE_CLAVE ?? "").replace(/^~(?=\/)/, homedir());
const token = opcion("--token") ?? process.env.AGENTE_TOKEN ?? ""; // a secret: never logged, never in an error text
const numiniaUrl = opcion("--numinia") ?? process.env.NUMINIA_URL ?? "", org = opcion("--org") ?? process.env.AGENTE_ORG ?? "", mundoId = opcion("--mundo") ?? process.env.AGENTE_MUNDO ?? "";
if ((numiniaUrl !== "") !== (org !== "")) { log("[puente] el modo organización necesita las dos cosas: NUMINIA_URL (https://numinia.com) y AGENTE_ORG (el id de la organización)"); process.exit(2); }
if (numiniaUrl && !/^https?:\/\//.test(numiniaUrl)) { log("[puente] NUMINIA_URL debe empezar por https:// (o http:// en pruebas)"); process.exit(2); }
if (token && ruta) { log("[puente] AGENTE_TOKEN y AGENTE_CLAVE a la vez: elige una sola forma de entrar (el token, lo más fácil, o la clave)"); process.exit(2); }
if (token && !numiniaUrl) { log("[puente] AGENTE_TOKEN solo vale para la IA de una organización: faltan NUMINIA_URL y AGENTE_ORG"); process.exit(2); }
if (token && !FORMA_TOKEN.test(token)) { log("[puente] AGENTE_TOKEN no tiene la forma de un token de acceso (ntk_ y 43 caracteres); cópialo entero del panel «Agentes» de numinia.com"); process.exit(2); }
if (!url || !id || (!ruta && !token)) { log("[puente] faltan MUNDO_URL, AGENTE_ID y AGENTE_TOKEN o AGENTE_CLAVE (o --url --id --token|--clave). La clave: node tools/agente.ts nuevo <id>"); process.exit(2); }

let privada: ReturnType<typeof clavePrivada> | undefined;
if (!token) try { privada = clavePrivada(readFileSync(ruta, "utf8")); } catch (e) { log(`[puente] no puedo leer la clave ${ruta}: ${(e as Error).message}`); process.exit(2); }
let biblioteca: Modelo3D[] = [];
try {
  const f = process.env.MOTOR_BIBLIOTECA ?? fileURLToPath(new URL("../features/objetos/biblioteca.json", import.meta.url));
  const b = JSON.parse(readFileSync(f, "utf8")) as { modelos?: Modelo3D[] };
  biblioteca = (b.modelos ?? []).filter((m) => /^[a-z0-9-]{1,32}$/.test(m.id) && /^[0-9a-f]{64}$/.test(m.modelo)).map(({ id, nombre, modelo }) => ({ id, nombre, modelo }));
} catch { log("[puente] sin biblioteca de modelos: puedo hablar y moverme, no colocar"); }

// The agent's card (read-only answers to «/<agent> <text>» while its brain is not listening): AGENTE_TARJETA = the card's file, or the archive's
// folder (<dir>/agents/<id>/OPERATOR.md or <dir>/<id>/OPERATOR.md). Read again at every call, so an edited card answers at once; unreadable = silent.
const tarjetaRuta = (opcion("--tarjeta") ?? process.env.AGENTE_TARJETA ?? "").replace(/^~(?=\/)/, homedir());
const tarjeta = tarjetaRuta ? (): string | null => {
  const candidatas = /\.md$/i.test(tarjetaRuta) ? [tarjetaRuta] : [join(tarjetaRuta, "agents", id, "OPERATOR.md"), join(tarjetaRuta, id, "OPERATOR.md")];
  for (const f of candidatas) { try { return readFileSync(f, "utf8"); } catch { /* next */ } }
  return null;
} : undefined;

const vozCmd = (opcion("--voz-cmd") ?? process.env.AGENTE_VOZ_CMD ?? "").trim();

let puente: PuenteMundo;
try { puente = new PuenteMundo({ url, id, ...(vozCmd ? { voz: vozDeComando(vozCmd) } : {}), ...(tarjeta ? { tarjeta } : {}), ...(privada ? { firmar: (b) => firmarBillete({ ...b, privada: privada! }) } : {}), biblioteca, log, ...(numiniaUrl ? { pedirPase: token ? pedirPaseToken({ numiniaUrl, org, agente: id, token }) : pedirPaseHttp({ numiniaUrl, org, agente: id, privada: privada! }), ...(mundoId ? { mundo: mundoId } : {}) } : {}) }); } catch (e) { log(`[puente] ${(e as Error).message}`); process.exit(2); }
const mcp = new ServidorMcp({ nombre: "numinia-mundo", version: infoMotor().build, herramientas: () => puente.herramientas(), recursos: () => puente.recursos(), recetas: () => puente.recetas(), instrucciones: INSTRUCCIONES, log });
mcp.escuchar(process.stdin, process.stdout);
puente.arrancar();
log(`[puente] «${id}» → ${url} · ${biblioteca.length} modelos para colocar · MCP por stdio${vozCmd ? " · con voz (--voz-cmd)" : ""}${numiniaUrl ? ` · IA de la organización «${org}» (pases de ${numiniaUrl}, con ${token ? "token" : "clave"})` : ""}`);
process.stdin.on("end", () => { puente.parar(); process.exit(0); }); // the agent closed us: leave the world
for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => { puente.parar(); process.exit(0); });
