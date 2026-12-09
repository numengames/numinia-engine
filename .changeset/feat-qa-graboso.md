---
"numinia-engine": minor
---

## 2026-12-07 10:30 · qa · El Graboso alimenta la sesión de QA · hecho
- Qué: en un mundo en modo QA (`MOTOR_QA=1`) cada clip que el probador graba con el Graboso desde dentro del mundo (a mano, como siempre) se guarda también en el servidor: `POST /qa/clip` (solo en modo QA, billete de invitado, tope 64 MB por clip y 2048 MB por mundo, un clip a la vez por dirección) escribe `<MOTOR_MUNDO>/sesiones/clips/clip-<UTC>-<xxxx>.webm` y una línea `k: "clip"` en `sesiones-<día>.jsonl` (fichero, bytes, segundos dichos por la página, sesión, clase de aparato, posición). La página, con QA permitida y activa, lo sube al guardar el clip y lo dice en voz alta: «Clip guardado en la sesión de QA». Fuera de QA no cambia nada (ni ruta ni petición).
- Números: sin medir (límites `qa_clip_max_mb` y `qa_clips_total_mb`, tipo `config`); ni huella ni formato de red cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `feat/qa-graboso`.
- Siguiente: que «Terminar QA» del taller copie los clips a la entrada del diario (hecho en el taller, pestaña «QA del motor»).
