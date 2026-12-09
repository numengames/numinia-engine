# Escuchar y la ficha de aventura (lector.ts, dialogo.ts)

**Escuchar.** Toda conversación con una persona trae el botón «Escuchar» (solo si el navegador tiene voz: `speechSynthesis`). Al
pulsarlo, la voz del propio aparato lee la caja en voz alta (nada sale del aparato), una luz pequeña con estela corre sobre la palabra
que se dice y la tinta de lo ya leído se apaga (CSS Custom Highlight API; sin ella, solo la luz). En el sitio del botón sube la barra
del lector, dentro de la caja: reproducir/pausa, el nombre (la aventura o quien habla), el tiempo «0:08 / 0:20», una regla que se puede
tocar o mover con ← → Inicio (empieza en la frase, nunca a media palabra), la velocidad (1 → 1,25 → 1,5 → 2 → 0,75; se recuerda en
`localStorage` `lector:ritmo`) y la X que la para. Una línea nueva o cerrar la caja paran la voz.

- `apps/plaza/lector-logica.ts`: la parte pura (frases de ≤ 220 caracteres, dónde va la voz cuando el navegador no da límites de
  palabra, reloj, velocidades). Probada en `test/lector.test.ts`.
- `apps/plaza/lector.ts` + `lector.css`: la parte de página, en su propio trozo: se descarga en el primer «Escuchar» (un mundo donde
  nadie escucha no la descarga). `crearLector({ zona, barra, titulo, alCambiar })` sirve para cualquier panel: lee el texto visible de
  `zona` (salta botones, `kbd`, svg y lo marcado `data-no-leer`) y monta su barra en `barra`.
- `zona` puede ser un elemento o una función que da varios (`() => HTMLElement[]`): se leen en orden y cada uno es un bloque (así lee
  el libro: título, relato y cada paso). `papel: true` pone la luz y la tinta seca en colores oscuros, para una superficie clara
  (la página del libro); usa sus propios nombres de resaltado (`lec-seco-papel`), así dos lectores a la vez no se pisan.
  Si la página se redibuja bajo la voz con las mismas palabras, la lectura sigue; si cambian, se para. `refrescar()` repinta las
  etiquetas (cambió el idioma).
- Con «menos movimiento» la luz salta sin estela y la barra aparece sin animación; con «más contraste» la tinta no se apaga.

**La ficha de aventura.** Cuando una respuesta de la persona da una aventura (`dar_mision`), el evento `dialogo` (`pnj` v9) trae
también su ficha: `mision`, `titulo`, `resumen`, `objetivos` (un paso por línea, hasta 512 bytes) y `premios` (vacíos = no ofrece
ninguna; el cambio solo añade campos al final, con valor por defecto). La caja pasa a ser la ficha (`data-ficha="mision"`): quién te
habla, «Aventura nueva» y el título, Escuchar, lo que te dice (y el resumen de la aventura si la línea es corta, < 120 caracteres),
«Lo que tienes que hacer», «Lo que recibirás» y las respuestas al pie (E acepta, Q «ahora no»; quedan a la vista aunque la ficha
tenga que desplazarse). En el PC va al lado de la persona, a su altura; si no cabe en los sitios normales, `anclar.ts` la desliza por
su lado hasta un hueco que no tape ningún panel (ni la barra de habilidades). En el móvil sube desde abajo, a lo ancho, sin teclas.
Pruebas: `test/lector.test.ts` (la ficha por el enchufe real), `test/anclar.test.ts`, `test/dialogo-e.test.ts`.

**Escuchar en el libro** (`apps/plaza/libro-escuchar.ts`, Aventuras e Insignias). Es el mismo lector, no otro: `crearEscuchar(pagina,
bloques, titulo?)` pone el botón «Escuchar» dentro de la página que se lee y, al primer clic, carga `lector.ts` en su trozo y lo crea con
`zona: bloques`, `papel: true` y la barra en un elemento vacío al pie de la página (`#libro .lec-barra`, lector.css). El botón hace de
play/pausa (Escuchar → Pausa → Seguir); el nombre de la barra es el título de la aventura o la insignia (por defecto, el primer bloque,
`tituloDe`). Si el aparato no tiene voz (o no en el idioma de la página) el botón sale desactivado y dice por qué en texto. La voz se
para al cambiar de aventura, de sección o de idioma, al volver a la lista en pantalla estrecha y al cerrar el libro (un
`IntersectionObserver` sobre la página: si deja de verse, para).
