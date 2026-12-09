# Typing in VR (J3c): system keyboard or dictation for the chat

Inside an immersive session the page's HTML is not drawn, so the chat box of the computer is out of sight. The VR menu's
«Chat» section (`apps/plaza/xr-menu.ts`) always has the six quick phrases; J3c adds a row of up to two buttons above them,
**offered by what the browser can do, never by its name**:

| Button | Offered when | What it does |
|---|---|---|
| Keyboard | the browser has `navigator.virtualKeyboard`, or at least the chat's text box can be focused | opens the chat box (`apps/plaza/chat.ts` `abrir()`), focuses it and asks the system keyboard to show; Enter sends through the same `chat.decir(texto, "cerca")` as on the computer, Escape/«Close keyboard» closes |
| Dictate | a `SpeechRecognition` (or prefixed) constructor exists | listens once; the heard line is **shown, not sent**: «Send» says it near, «Again» listens again |

Neither → no row, and the footnote says «No keyboard or dictation here: tap a phrase.» Outside an immersive session nothing is offered.

## Honest limits

- An immersive session has no DOM overlay, so whether a system keyboard really appears after the press cannot be known in
  advance. The page checks that the box kept focus 0.7 s later; if not, it closes the box and says «The keyboard did not
  open. Use dictation or a phrase.» Not yet tried on a real headset (row X1): only the emulator and unit tests.
- Dictation uses the browser's own speech service; where that service sends audio to a server is the browser's business,
  and it starts only when the person presses «Dictate». The text goes through the same rules as typed text (200 bytes,
  pace, silence).

## Where things are

- `apps/plaza/escribir-vr-logica.ts` — pure: `formasDeEscribir(caps)`, `vistaEntrada(caps, dictado, tecladoAbierto)`, `recortarBytes`, `textoErrorDictado`.
- `apps/plaza/escribir-vr.ts` — the controller (`montarEscribirVR`) with everything the browser gives injected; `__numinia.escribirVR` in the page.
- `packages/render/src/menu-chat.ts` / `menu-invocado.ts` — `disposicion(true)` and the `entrada` row of `ContenidoChat` (after the phrases, so their button ids do not move).
- Tests: `test/escribir-vr.test.ts`; browser leg: `tools/e2e-piernas/menu-vr.mjs` (keyboard line, dictation with a stand-in recogniser).

Accessible path: the row is made of ordinary panel buttons (ray + trigger); the computer's Enter-opens-chat path is unchanged.
This is part of the existing chat, not a new feature, so it has no Entorno switch of its own.
