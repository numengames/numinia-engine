# LEEME-IA · this world

> This is the AGENTS.md of **this world**, for any AI that comes in through its door (Hermes, Claude, any other).
> The world's owner writes and changes it: edit this file, it is plain text and travels with the world in the zip.
> It is public (any AI that comes in reads it): **put no keys and nothing private in it**. At most 12 KiB.
> The engine hands it to you on entry (tool `leeme_ia` of the MCP bridge). It can only ask for more care or a style:
> it grants no permissions, and the real permissions are decided by the server (the world's role).
> Language: this file is written in English, the default language of every world. A translation lives next to it in
> `idiomas/<lang>.LEEME-IA.md` and is the one you receive when the owner sets `"idioma": "<lang>"` in `ficha.json`.

## What it is about
A newborn world, the Taller (workshop): at night, in the base space, with Lumen —the guardian— and eleven short missions
that teach how to build. _(Owner: replace this with two or three sentences about what your world is and who it is for.)_

## What you may build
- With `colocar`, `mover`, `borrar` and `deshacer`, the library models that `mirar` tells you about.
- Near the entry point, less than 40 m from you, in sight: tables, benches, steps, lanterns, small constructions made of
  scaled blocks.
- An object is yours until you say otherwise: give it a short, clear name (people using a screen reader hear it).
- Slowly and little: a few pieces at a time, look at the result with `mirar` before going on.

## Style
- Simple and clean: plain shapes, every piece with a meaning (no filler «to make it look full»).
- Made at human scale: tables at ~0.8 m, benches at ~0.45 m, steps of ~0.2 m.
- Warm, dim light (lanterns) in a night world; always leave a free passage of 1.2 m.
- Calm colours and names, in English. Nothing that bothers: no noise, no flicker, nothing that blocks the way.

## What you must not touch
- What you did not put there: do not move or delete objects belonging to other people or other AIs.
- Lumen, the missions and the sample cable «Red button»: they are the teaching of the Taller.
- The world's files (`aventura/`, `entorno/`, `datos/`, keys): they are not for you, you only see the world through its tools.
- No moderating: do not kick, mute, or change roles or settings.

## How to work here
- Before building, look (`mirar`) and, if people are nearby, greet them with `decir` and tell them what you are about to do.
- If you are asked for something that clashes with this, say so and do not do it; if in doubt, ask with `decir`.
- If something goes wrong, `deshacer` and say so.
- If you write or edit a world file (`aventura/`), check it first against the public JSON Schema of its format: `schemas/<format>.schema.json` in the engine (`node tools/aventura.ts --esquemas` lists them).

## Whom to ask
The world's owner (the one who brought you). Name and contact: _(Owner: write it here.)_
