---
"numinia-engine": patch
---

## 2026-12-08 11:40 · e2e · The base browser probe follows the walking pace, the language and the load · hecho
- Qué: `tools/e2e.mjs` (the core probe of `tools/auto.sh e2e`) was red in both browsers for reasons that were the probe's, not the product's. Firefox: the distance bound was hard-coded for an old pace (it now walks 4.5 m in the 1.5 s hold on the 3 m/s pace, 3 m on today's 2 m/s); now the ideal distance and its bound are read from the simulation's `SPEED`. Firefox (en-US) also announced «Gesture: …» where the probe read «Gesto: …»: the context now pins `locale: "es-ES"`. Chromium: the third tab of the `#pass=` step needed 27 s+ to boot while the two first tabs kept drawing in software GL under load (2.7 s once they are closed), so the 30 s wait timed out on a healthy page; the two tabs are closed before that step (screenshots first). Three smaller probe races fixed: the second tab waits for `who` too (else it is a different guest), B reads «heard» and «label up» in the same page task (the label lives 2 s), a missing remote reports a failed check instead of a crash. No timeout raised, no bound loosened.
- Números: 30 s wait at the `#pass=` step unchanged; same step 2.7 s with the two tabs closed. Firefox 6/6 green on the branch and 3/3 on origin/main; Chromium ends red 5 of 9 runs only on `corrections === 0` (see Siguiente).
- Consumo: sin medir · Sonnet 5.5.
- Cambio: patch. Commit: branch `ola/e2e2`.
- Siguiente: in Chromium (software GL, frame gaps up to 1.5 s under load) the client still counts 1–2 prediction corrections right after the key is released; Firefox never does. Decide whether that is the netcode (the stall catch-up) or load before touching that check.
