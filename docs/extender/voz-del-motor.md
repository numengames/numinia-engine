# The engine's own voice (V3)

What the page announces (the cards' `announce`, `anunciar()`) already reaches screen readers through the live regions (V1).
V3 adds the engine's own voice for people who have none: the device's `speechSynthesis`, driven by a queue.

- **Queue (pure):** `packages/client/src/voz-cola.ts` (`crearColaVoz`). Priority = the card's `importance`: 0 ambient (never
  spoken), 1 normal, 2 important, 3 safety. Highest priority first, then arrival order.
  - A strictly higher priority **cuts** the line being said. A cut important line comes back first of its turn; a cut normal line is dropped.
  - Lines wait at most 8 s (normal) or 20 s (important) and are then dropped instead of read late; safety never goes stale.
  - At most 5 lines wait; a newcomer pushes out the oldest lowest-priority one. The same text within 3 s is said once.
  - While it speaks, music, ambience and effects step back (`audio().duck`, the same ducking as nearby voices) and return 0.4 s after the last line.
  - Text is cut at 240 characters; an error in the voice or the audio loses one line, never the queue.
- **Page:** `apps/plaza/voz-motor.ts` gives it a mouth (`speechSynthesis`, language = the page's) and one door for features:
  `decirVoz(texto, importancia)`. Everything that goes through `announce` or `anunciar` is spoken.
- **Setting:** Accessibility → «Spoken notices» (`accesibilidad.vozMotor`), **off by default** (a screen reader already reads
  the live regions: both at once would say everything twice) and offered only where the device has `speechSynthesis`.
  Turning it off silences what is being said on the next tick.
- **Cut it:** the Control key, or `__numinia.voz.cortar()`. Agents also have `__numinia.voz.decir(texto, importancia)` and `__numinia.voz.estado()`.
- **Not here:** the device voice cannot go through the Web Audio graph, so it is not on a bus: its volume is the device's.
- Tests: `test/voz-cola.test.ts` (the queue), `test/voz-motor.test.ts` (the page side with a fake mouth).
