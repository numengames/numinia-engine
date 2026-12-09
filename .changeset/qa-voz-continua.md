---
"numinia-engine": minor
---

## 2026-12-07 19:26 · qa · Voz continua del probador en la sesión de QA · hecho
- Qué: en un mundo en modo QA (`MOTOR_QA=1`) y con la QA activa en la página, el primer gesto del probador (clic, tecla o toque) pide el micrófono y la voz se graba mientras dura la sesión, en trozos de 30 s; cada trozo se sube a `POST /qa/voz` (solo modo QA, billete de invitado, 8 MB por trozo y 1024 MB por mundo, uno a la vez por dirección) y se guarda en `<MOTOR_MUNDO>/sesiones/voz/voz-<UTC de inicio, con milisegundos>-<xxxx>.webm`, con una línea `k: "voz"` en `sesiones-<día>.jsonl` (fichero, bytes, inicio UTC acotado por el servidor, segundos, sesión, clase de aparato) para transcribirla luego con la hora de cada frase. Una pastilla roja «● Voz QA» (arriba, en el centro) avisa siempre que graba; tocarla pausa y reanuda; sin micrófono lo dice y no insiste. Al ocultarse la página se cierra y sube el trozo en curso. Fuera de QA no cambia nada (ni ruta, ni micrófono, ni petición).
- Números: sin medir (límites `qa_voz_trozo_max_mb` y `qa_voz_total_mb`, tipo `config`); ni huella ni formato de red cambian.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: branch `qa/voz-continua`.
- Siguiente: que «Terminar QA» del taller copie `sesiones/voz/` a la entrada del diario y transcriba cada trozo con su hora.
