# Piernas del e2e, una por área

`tools/auto.sh e2e` ejecuta cada `tools/e2e-piernas/*.mjs` después de las piernas de siempre, con:

- `BASE`: la página (`http://127.0.0.1:<vite>/?webgl2&server=ws://127.0.0.1:<servidor>`),
- `SERVER_HTTP`: el lado HTTP del servidor (`http://127.0.0.1:<servidor>`).

Una pierna abre sus pestañas (copia `open()` de `tools/e2e.mjs`), comprueba lo suyo, deja el mundo como lo
encontró (borra lo que coloca), imprime en JSON lo que vio y sale con 0 solo si todo está bien.
Un fichero por área: así el trabajo en paralelo no choca en `tools/e2e.mjs` ni en `tools/auto.sh`.

Excepción: `bienes.mjs` (N18) arranca **su propio** servidor y página (8796/5178; `E2E_SERVER_PORT`/`E2E_VITE_PORT`)
porque necesita un mundo que firme (`MOTOR_SECRET`) y una copia de la aventura con `bienes/confianza.json` que confíe
en un mundo de prueba; ignora `BASE` y lo borra todo al salir. Igual `suelo.mjs` (D-045, 8797/5179): un mundo
desechable con `sueloMinimo: 1`, un punto de vuelta y una plataforma sólida a 3 m con un hueco alrededor; nada de
producción.

Igual `lucha.mjs` (combate h2, 8798/5180): un mundo desechable con la criatura de la casa junto a la aparición; comprueba la tarjeta de novedades, el HUD con Estado y Carga, que la tecla 3 sin Carga se rechaza con aviso, y que la tecla 1 sube la Carga y la 2 la baja. Con `E2E_PVP=1` (`pvp: true` en su `entorno.json`) entra una segunda persona en otro contexto del mismo navegador y mira los rótulos de Estado sobre ella.

Lo que una pierna necesita como fixture (p. ej. `datos/pantalla.webm`, un segundo de vídeo de 667 bytes para la pierna
`pantalla`) va en `datos/`: el bucle solo ejecuta `*.mjs`.

**Piernas lentas.** Una pierna cuya primera línea es `// e2e-lenta` tarda minutos (con la máquina cargada, hasta 3) y trae su
propio servidor: `tools/auto.sh e2e` la salta salvo que pongas `E2E_LENTAS=1`. Hoy, `dardos-duelo.mjs` (AR-D5, 8799/5181;
`E2E_SERVER_PORT`/`E2E_VITE_PORT`): el duelo de dardos entero con un PC y una Quest 3 emulada con pared; se corre sola con
`node tools/e2e-piernas/dardos-duelo.mjs`. Y `dardos-enlace.mjs` (dardos enlazados E1; 8913 Torre / 8911 otro mundo / 5311, `E2E_TORRE_PORT`/`E2E_MUNDO_PORT`/`E2E_VITE_PORT`): dos servidores y dos navegadores; la Quest emulada de un mundo pulsa «Entrar en AR», elige los dardos de la Torre, acepta sus normas en pantalla y juega en su pared (E2: selector, normas y clics reales; más una pasada de móvil, la Torre sin enlace y la Torre caída).

Y `voz-vr.mjs` (v10, 8891/5291, `E2E_SERVER_PORT`/`E2E_VITE_PORT`): la voz por cercanía con otra persona cuando una está en gafas (IWER) y la otra en la página plana, ambas con micrófono falso de Chromium, tras la burbuja de normas: la puerta calla al que no ha aceptado, al aceptar dentro de VR el micrófono NO se abre solo (privacidad, keymap v1; la fila «Micrófono» del menú de muñeca lo abre), las tramas cruzan en los dos sentidos, el oyente sigue a la cabeza (paseo de 4 m en la habitación) y salir de VR con el micrófono abierto no duerme el audio. Se corre sola: `node tools/e2e-piernas/voz-vr.mjs`.

`despertares.mjs` (HID1, principio 2: el móvil no se calienta): cuenta cuántos callbacks de `setInterval`/`setTimeout` hace la página por segundo, por sitio que los programa (la línea de la pila), con 5 s visible e inactiva y 5 s con la página oculta (`document.hidden` y `visibilityState` forzados más un `visibilitychange`, lo mismo que le dice un cambio de pestaña). Falla si algún temporizador de repintado migrado a `cadaVisible` sigue sonando oculto, si oculto pasa de `HIDDEN_MAX` callbacks/s o no baja lo bastante respecto a visible. Cuenta callbacks, no batería ni CPU; el Chromium sin cabeza no estrangula las pestañas ocultas como un móvil. `HID_SALIDA=<fichero>` guarda el JSON (para comparar antes y después).

Y `constructor-deshacer.mjs` (RB1): el mover de grupo y su deshacer de un paso, con dos contextos (dos invitadas). Coloca tres bloques por la API, los selecciona, arrastra la flecha X (la del centro del grupo) una vez y comprueba en la otra pestaña que los tres se movieron lo mismo; un Ctrl+Z los devuelve a la vez, Ctrl+Y los mueve de nuevo, y borra los tres. El encaje, el rectángulo y el giro/escala de grupo ya los cubre `constructor-grupo.mjs`.

Y `ia-habla.mjs` (IA7, 8927/5327, `E2E_SERVER_PORT`/`E2E_VITE_PORT`; `VOZ_MS` = duración del habla falsa): lo que una IA dice con `hablar` llega a quien está cerca y no a quien está lejos. Arranca su servidor con un agente registrado y el lanzador real `tools/mcp-mundo.ts --voz-cmd` por MCP/stdio, con un «programa de voz» falso (un seno de 800 ms); sin modelo, sin voz real, nada grabado. Dos páginas sin micrófono: A junto a la IA, B a 45 m (punto del mapa). `hablar` «cerca»: A lee la línea y recibe las 40 tramas (contador `voz.estado.recibidas`), B ni línea ni tramas; `hablar` «zona»: B lee la línea pero sigue sin tramas (la voz siempre es cerca); control: B vuelve junto a la IA y recibe las 40. Se corre sola: `node tools/e2e-piernas/ia-habla.mjs` (~30 s, lenta: `tools/auto.sh e2e` la salta sin `E2E_LENTAS=1`).
