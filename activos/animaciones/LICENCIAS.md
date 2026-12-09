# Animaciones de la casa (.vrma) — licencias (J1)

Todas salen de **Quaternius — Universal Animation Library (UAL1, «Standard»)**, CC0, salvo `brioso.vrma` (abajo, CC BY 4.0 con crédito):
- <https://quaternius.com/packs/universalanimationlibrary.html>: «License: CC0» y «Free to use in personal,
  educational and commercial projects (CC0 License)» (página leída el 2026-10-15; copia en
  `work/movimientos/raw/quaternius/ual1.html`).
- <https://quaternius.itch.io/universal-animation-library> (licencia del recurso CC0).

Original: `work/movimientos/raw/quaternius/UAL1_Standard.fbx` (24.908.124 bytes, sha256 en `conversion.json`).
Un original → dos construcciones: estos `.vrma` para este motor (`tools/vrma/convertir.mjs`) y los `.glb` para Hyperfy
(`work/movimientos/conversion/`). Nunca se edita una construcción a mano: se vuelve a lanzar el conversor.

| Fichero | Clip de UAL1 | Para qué |
|---|---|---|
| `quieto.vrma` | `Idle_Loop` | de pie, respirando |
| `andar.vrma` | `Walk_Loop` | andar (paso natural 0,80 alturas de cadera por segundo) |
| `trotar.vrma` | `Jog_Fwd_Loop` | andar deprisa / trotar (5,18 alturas de cadera por segundo) |
| `correr.vrma` | `Sprint_Loop` | correr, más de 5 m/s (7,77 alturas de cadera por segundo) |
| `saltar.vrma` | `Jump_Loop` | en el aire |

### La rueda de movimientos (J7b)

Los movimientos que un jugador elige en la rueda (`features/gestos/movimientos.ts`), del mismo original y con el mismo
conversor. Se descargan uno a uno, la primera vez que alguien cerca hace ese movimiento; nunca al entrar.
Fuera a propósito (12 de los 45 clips de UAL1): `A_TPose` (la pose de referencia), los ciclos que necesitan desplazarse
(`Walk_Formal_Loop`, `Crouch_Fwd_Loop`, `Swim_Fwd_Loop`, `Jump_Start`, `Jump_Land`), los gemelos con desplazamiento de
raíz `Roll_RM` y `Sword_Attack_RM` (la cadera se sale de la cápsula), dos poses de un solo fotograma (`Pistol_Aim_Down`,
`Pistol_Aim_Neutral`) y dos salidas (`Sitting_Exit`, `Spell_Simple_Exit`: andar termina el movimiento al momento).

| Fichero | Clip de UAL1 | Para qué |
|---|---|---|
| `saludar.vrma` | `Idle_Loop + saludo` | saludar con la mano (UAL1 gratis no trae saludo: el cuerpo de `Idle_Loop` y el brazo derecho escrito en `tools/vrma/convertir.js`; obra derivada, también CC0) |
| `asentir.vrma` | `Idle_Loop + asentir` | decir que sí con la cabeza (UAL1 gratis no trae ninguno: el cuerpo de `Idle_Loop` y la cabeza escrita en `tools/vrma/convertir.js`; obra derivada, también CC0) |
| `negar.vrma` | `Idle_Loop + negar` | decir que no con la cabeza (ídem) |
| `pensar.vrma` | `Idle_Loop + pensar` | la mano en la barbilla (ídem) |
| `senalar.vrma` | `Idle_Loop + senalar` | señalar con el brazo derecho extendido (ídem) |
| `hablar.vrma` | `Idle_Talking_Loop` | hablar con las manos |
| `antorcha.vrma` | `Idle_Torch_Loop` | alzar una antorcha |
| `bailar.vrma` | `Dance_Loop` | bailar |
| `agachado.vrma` | `Crouch_Idle_Loop` | en cuclillas |
| `caer-muerto.vrma` | `Death01` | caer y quedarse en el suelo |
| `conducir.vrma` | `Driving_Loop` | hacer que conduce (sentado en el aire) |
| `arreglar.vrma` | `Fixing_Kneeling` | arrodillarse y arreglar algo |
| `golpe-pecho.vrma` | `Hit_Chest` | encajar un golpe en el pecho |
| `golpe-cabeza.vrma` | `Hit_Head` | un golpe en la cabeza («¡Ay!») |
| `usar.vrma` | `Interact` | tocar algo delante |
| `coger.vrma` | `PickUp_Table` | coger algo de una mesa |
| `pistola-arriba.vrma` | `Pistol_Aim_Up` | manos arriba (se queda en la última pose) |
| `pistola-guardia.vrma` | `Pistol_Idle_Loop` | apuntar con las dos manos |
| `pistola-recargar.vrma` | `Pistol_Reload` | recargar |
| `pistola-disparar.vrma` | `Pistol_Shoot` | disparar |
| `directo.vrma` | `Punch_Cross` | golpe fuerte |
| `jab.vrma` | `Punch_Jab` | golpe rápido |
| `empujar.vrma` | `Push_Loop` | empujar algo pesado |
| `rodar.vrma` | `Roll` | voltereta en el sitio |
| `sentarse.vrma` | `Sitting_Enter` | sentarse (entrada) |
| `sentado.vrma` | `Sitting_Idle_Loop` | sentado |
| `sentado-hablar.vrma` | `Sitting_Talking_Loop` | sentado hablando |
| `hechizo-preparar.vrma` | `Spell_Simple_Enter` | preparar un hechizo (entrada) |
| `hechizo-sostener.vrma` | `Spell_Simple_Idle_Loop` | sostener el hechizo |
| `hechizo-lanzar.vrma` | `Spell_Simple_Shoot` | lanzar un hechizo |
| `flotar.vrma` | `Swim_Idle_Loop` | nadar en el sitio |
| `espada-tajo.vrma` | `Sword_Attack` | golpe de espada |
| `espada-guardia.vrma` | `Sword_Idle` | espada en guardia |

Los sha256 y bytes de cada uno están en `activos/avatares/catalogo.json`; la conversión (duraciones, pasos medidos,
huesos) en `conversion.json`.

E3 (2026-10-18): `andar`, `quieto` y `saltar` van empaquetados con `EXT_meshopt_compression` sin pérdida
(`node tools/aligerar-activos.ts` tras `tools/vrma/convertir.mjs`; cada valor decodifica igual). `correr` y `trotar`
no ganaban y se quedan como salen del conversor. La licencia (CC0) no cambia.

### El andar brioso (`brioso.vrma`) — la única que no es CC0

El andar de la casa pasó de 1,6 a 2,0 m/s (formato 7 de la simulación) y el paseo de UAL1 (0,72 m/s) no lo dibuja sin que los pies patinen:
UAL1 y UAL2 no traen un andar rápido. Este sale de una captura de movimiento real.

- **Fuente:** *The 100STYLE Dataset*, Ian Mason (2022), <https://ianxmason.github.io/100style/> y <https://zenodo.org/records/8127870>.
  Licencia **CC BY 4.0** (<https://creativecommons.org/licenses/by/4.0/>): la ficha de Zenodo dice `cc-by-4.0`, y la página del conjunto pide, para uso
  creativo o comercial, citarlo de forma adecuada, «The 100STYLE Dataset - Ian Mason».
- **Crédito que hay que mantener** (aquí y en cualquier lista de créditos del producto): *The 100STYLE Dataset — Ian Mason, CC BY 4.0*.
- **Original usado:** `Rushed_FW.bvh` (andar hacia delante, estilo «Rushed»), 60 fps, esqueleto XSens de 28 huesos; fotogramas 1893–1941 (un ciclo de
  0,8 s, dos pasos). sha256 del original: `c6fd20797c3d75afd99ea9c8588ac89d722912083703ef778012d0c7e1a91758` (también en `conversion.json`, `externo`). El
  `.bvh` no está en el repositorio (≈ 2,5 MB): se baja de la página del conjunto.
- **Cambios (CC BY 4.0 los pide por escrito):** `tools/vrma/bvh-a-vrma.mjs` quita el desplazamiento del cuerpo (el ciclo anda en el sitio), cierra el bucle
  repartiendo la diferencia entre el último fotograma y el primero, lleva el esqueleto al humanoide VRM 1.0 (la captura va con la T como pose de reposo),
  baja el ciclo para que el dedo del pie más bajo toque el suelo y remuestrea a 30 fps. Los dedos de la mano no vienen en la captura: llevan la mano relajada
  de `andar.vrma`. Obra derivada, también CC BY 4.0.
- **Rechazadas por la licencia** (mirado el 2026-12-05): LAFAN1 (CC BY-NC-ND 4.0: no comercial y sin derivadas). Sin mirar a fondo y no usadas: ACCAD
  (CC BY 3.0, exige crédito igual) y CMU (sus términos no son CC0/CC BY).

| Fichero | Clip | Para qué |
|---|---|---|
| `brioso.vrma` | `Rushed_FW` (100STYLE), 1893–1941 | andar a paso vivo, 2,0 m/s (paso natural 1,87 alturas de cadera por segundo) |
