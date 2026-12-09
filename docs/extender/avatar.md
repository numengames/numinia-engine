# Avatar (avatar v1): the picker, and what the server keeps of your choice

`features/avatar` stores **which body you wear**: one of the house avatars or your own `.vrm`. The choice is saved with your identity
(it comes back on reload) and reaches everybody as shared state. The world's own extra avatars are another page:
see `docs/extender/avatares-propios-del-mundo.md` (they use this same verb with `tipo: "subido"`). Source:
`features/avatar/feature.ts:avatar` (declaration), `features/avatar/server.ts` (keeps and mirrors), `features/avatar/client.ts` (registers only),
`apps/plaza/avatar.ts:montarAvatar` (the picker and the upload), `packages/render/src/avatares-politica.ts:elegirAvatar` (default).

## Turn it on
Always on (`level: "base"`, composed in `features/servidor.ts` and `features/cliente.ts`; no Entorno switch). A world narrows or sets the
default through `ficha.json` `avatar` (see `docs/extender/ficha-mundo.md`); nothing else to configure.

## Verb, event, state
- Intent `elegir {tipo, modelo, sha, ext, escala}` (spoken «elegir tu avatar»; no rate of its own). Fields: `tipo` `casa|subido|modelo`,
  `modelo` int 0–999 (`MODELO_MAX`, an index in the house catalogue; the page wraps it to the catalogue size), `sha`/`ext` of your upload.
- Shape check (`features/avatar/feature.ts:motivoElegir`): `tipo` must be «casa» or «subido» (a person can **never** pick `modelo`: only
  the server gives it to an inhabitant with `apariencia`); `subido` needs a 64-hex `sha` (`SHA256`).
- Server checks (`features/avatar/server.ts`): `subido` must already be on this server (`api.activo`), else
  «ese .vrm no está subido a este servidor (súbelo primero)»; `ext` defaults to `vrm`. Nobody known (`api.who`) = ignored.
- Event `rechazado {motivo}` to the author only (≤ 160 bytes, sound `error`, importance 1). The only announcement: a successful pick is silent.
- State: key = the entity number; value `tipo`, `modelo`, `sha`, `ext`, `escala`. Entry removed on leave; restored from the store on
  identify. Store `id:<identity>` holds your last choice and survives restarts (`test/avatar.test.ts`). No entry = the world's default.
- **AIs do not choose**: an identity starting `ia-` (`feature.ts:esIA`) gets the house robot (`ROBOT_CASA`, Polybot), or the avatar its pass
  names (`ia.cuerpo`), or its own `.glb` when its inhabitant file has `apariencia`; its `elegir` is refused with «el cuerpo de una IA lo fija el mundo …».
  Reason: the mark of an AI cannot be dressed away (`features/avatar/server.ts`, the `roles` event `ia`).
- Card: none (an avatar is a person's body, not a thing placed in the world; agents read the state through their normal view).

## What a page shows
- Panel `avatar-panel` (role dialog, status line `aria-live`), opened from «Tú» → «Cambiar avatar» (no loose button): the house models
  (4 today, `activos/avatares/catalogo.json`), «De este mundo» if any, and «Upload your .vrm…».
- Upload, all **before** sending: `packages/net/src/ficheros.ts:comprobarFichero` (valid VRM container, 12 MB cap in `TOPES_MB`),
  `packages/server/src/vrm.ts:infoVrm` and `revisarAvatar` (a VRM, ≤ 10,000 triangles `TRIANGULOS_MAX_VRM`, licence **CC0 as the file itself says** and, for VRM 0.x, commercial use allowed;
  the first problem is shown and nothing is uploaded). This is a page-side check: `features/avatar/server.ts` only asks that the file exists (`api.activo`), so a
  hand-made client could pick any upload already on the server. Then `HEAD /a/<sha>.vrm`; if missing `PUT /a/<sha>.vrm` with
  the guest token; then `elegir`. Errors are said in the status line in the page's language.
- Drawing: only the nearest models are VRM, the rest capsules (`limits.json` `vrm_avatars_cap`, `vrm_avatars_max_m`, measured by `test/avatares.test.ts`).

## Accessible path
Spoken verb, announced refusal, a labelled dialog with real buttons; agents have no verb they may use (refused by design).

## Tests
`test/avatar.test.ts` (shape, A/B sees, upload not on server, restart), `test/ia-cuerpo.test.ts` (robot, pass body, AI cannot dress,
`apariencia`), `test/avatares.test.ts`, `test/avatares-biblioteca.test.ts`, `test/avatar-segundo-del-mundo.test.ts`, `test/avatares-mundo.test.ts`.

## Out of scope
Animations and VRM drawing (`packages/render`), the world's own avatars (linked page), customising a body, licence checks beyond `revisarAvatar`.
