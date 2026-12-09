// The game features this SERVER runs. One line per feature; delete a line to remove a feature.
// Imported by the composition roots (packages/server/src/main.ts, packages/cli/src/describe.ts). Recipe: docs/EXTENDER.md.
import type { ServerPart } from "../packages/feature/src/index.ts";
import gestos from "./gestos/server.ts";
import despertar from "./despertar/server.ts";
import objetos from "./objetos/server.ts";
import avatar from "./avatar/server.ts"; // H10: your avatar — house or uploaded .vrm, saved with your identity
import chat from "./chat/server.ts";
import frases from "./frases/server.ts"; // Y29: fixed phrases (the page picks an id from a short list; the server checks it and tells whoever is near, in their own language)
import misiones from "./misiones/server.ts"; // J5: two features, one engine: people (pnj) and quests (misiones)
import entorno from "./entorno/server.ts";
import franjas from "./franjas/server.ts"; // Y37: the band of the day (dawn, day, dusk, night), read from entorno's clock; announces each change once while the cycle runs
import director from "./director/server.ts"; // N6: the Game Director (scenes, narration, summons)
import elementos from "./elementos/server.ts";
import pesca from "./pesca/server.ts"; // v1: fishing (the server decides the bite, the fish and the catch)
import dardos from "./dardos/server.ts"; // v1: darts (the page sends aim + strength; the server decides where it lands and the score)
import bienes from "./bienes/server.ts";
import derribado from "./derribado/server.ts"; // Y45–Y47: falling is not dying (a world turns it on with derribado.json; lucha tells it who fell)
import asiento from "./asiento/server.ts"; // v1: sitting down for real (a world turns it on with asientos.json; the simulation seats the avatar)
import burbujas from "./burbujas/server.ts"; // v1: voice bubbles (only those inside hear each other; a world turns it on with burbujas.json; the relay decides)
import baculo from "./baculo/server.ts"; // v1: the Director's staff (whoever holds it directs; a world turns it on with baculos.json)
import dados from "./dados/server.ts"; // v1: dice the server rolls (a tower is a thing of the world; /tirar 2d6 in the chat); everyone near sees the same // N10: digital goods — a chest's «objeto» becomes yours (signed receipt, inventory)

import teletransporte from "./teletransporte/server.ts"; // N16: go next to someone connected now; a photo's place, if the world allows it
import web from "./web/server.ts";
import puertas from "./puertas/server.ts"; // J4: doors the server opens and closes (a button may open one)
import botones from "./botones/server.ts"; // J4: buttons the server counts; a server-only `senal` other features hear
import cogibles from "./cogibles/server.ts"; // J4: things anyone picks up and puts down; drawn in the carrier's hand
import naturaleza from "./naturaleza/server.ts"; // N4: relief, trees and grass from a seed (the world's naturaleza.json; the page builds it)
import espacioBase from "./espaciobase/server.ts"; // H2: the espacio base from the world's espacio-base.json (the page draws it)
import impulso from "./impulso/server.ts"; // movement feel: a 4.5 m dash once a second (+ once in the air); the server decides, the instance pushes
import vuelo from "./vuelo/server.ts"; // H2: fly with permission (/volar, /aterrizar; the world's `vuelo` in entorno.json says who; the instance decides)
import suelo from "./suelo/server.ts"; // D-045: back to the last safe spot after a fall (the instance does it; this tells the page)
import sucesos from "./sucesos/server.ts"; // Y48: world events that announce themselves, advance alone and reward every participant (a world turns it on with sucesos.json)
import espacios from "./espacios/server.ts"; // Y50: own private spaces, assigned by who directs (a world turns it on with espacios.json)
import contadores from "./contadores/server.ts"; // D-044: timers and counters everyone sees (the server keeps the clock, publishes once a second to the zone)
import disparadores from "./disparadores/server.ts"; // D-041: the cable — zone and button triggers a world wires in disparadores.json; one server-only `accion` per receiver
import cerradura from "./cerradura/server.ts"; // D-042: a lock that opens with a code (keypad, HTML too) or a key; the server decides
import movedores from "./movedores/server.ts"; // D-043: things the server moves and rotates with a duration, same for everyone (platform, sliding door, lift)
import lucha from "./lucha/server.ts"; // L1: creatures with coherence and a solid box; one melee blow (the server decides reach, cooldown, damage)
import ancestros from "./ancestros/server.ts"; // v1: the Salón de los Ancestros and the tribute to Asimov (a hologram that lights up near you and says the Three Laws + our AGW rules)
import inventario from "./inventario/server.ts"; // Y1: what each person owns; after misiones, whose `otorga` it listens to
import ia from "./ia/server.ts"; // ia-visible S3: the public card of every AI (state, who answers, what it may do); it hears the roles' «ia» event
import burbuja from "./burbuja/server.ts"; // ia-llamar S8: the action bubble of every AI (4 shapes, radius) and who is inside it, decided every 10 ticks; it hears the roles' «iaBurbuja» event
import llamar from "./llamar/server.ts"; // ia-llamar S10: call an AI by name, /name, key phrase or button; limits; delivered to the AI only; it hears the roles' «iaLlamada» and the bubble's events
import sonido from "./sonido/server.ts"; // S6: the catalogue of house sounds (27 CC0 ids served by their sha256); the server picks the id and the seed, so everyone hears the same variant at the same instant. Last, so it hears the cable's `suena`
import interruptores from "./funciones/server.ts"; // f1: feature switches (normas, dardos, pesca) the world's builder flips live; kept in funciones.json
import espejo from "./espejo/server.ts"; // mundo-hermes: a mirror of objects that live outside (a world turns it on with espejo.json; inert without it)
import fichaMundo from "./ficha-mundo/server.ts"; // H7: the world's title, picture, default avatar and people limit — set by its owner, kept in aventura/ficha.json
const funciones: ServerPart[] = [gestos, despertar, objetos, avatar, chat, frases, ...misiones, entorno, franjas, elementos, pesca, lucha, derribado, bienes, dardos, dados, baculo, asiento, burbujas, director, teletransporte, web, puertas, botones, cogibles, suelo, vuelo, naturaleza, espacioBase, fichaMundo, interruptores, espejo, espacios, sucesos, contadores, disparadores, cerradura, movedores, inventario, ancestros, ia, burbuja, llamar, sonido, impulso];
export default funciones;
