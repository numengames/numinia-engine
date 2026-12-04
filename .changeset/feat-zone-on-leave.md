---
"numinia-engine": minor
---

## 2026-12-04 10:50 · cable · Una zona del cable puede llevar `al_salir`: receptores que corren cuando sale la última persona · hecho
- Qué: `disparadores.json` acepta en una `zona` `"al_salir": [receptores]` (los mismos que `receptores`, hasta 8). Corren **una vez, cuando la última persona sale** y la zona se queda vacía (`quien` = quien salió; si se vació por una desconexión, `quien` 0 y se omiten los receptores que actúan sobre una persona). Salir no gasta usos ni espera el `cooldown`. El evento `disparado` lo anuncia («X sale de Z» / «Z se ha quedado vacía»); la frase del cable lo dice; el estado lleva `alSalir`; una edición en vivo del cable lo conserva. Sin `al_salir` nada cambia. Doc: `docs/extender/cable-al-salir.md`.
- Números: `test/cable-al-salir.test.ts` 7 pruebas; huella de referencia sin cambios.
- Consumo: sin medir · Sonnet 5.5.
- Cambio: minor. Commit: rama `feat/zone-on-leave`.
- Siguiente: editar `al_salir` desde el panel Cable y desde «Decirlo»; un modo «por persona» si alguien lo pide.
