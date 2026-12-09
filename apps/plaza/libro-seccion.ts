// The traveller's book is made of sections; each one paints only the inside of the page area it is given.
export type Seccion = {
  id: "aventuras" | "saber" | "mapa" | "codice" | "insignias";
  titulo: () => string;   // tx("…", "…")
  icono: string;          // a name that exists in apps/plaza/iconos.ts
  montar(cuerpo: HTMLElement): { refrescar?(): void; desmontar?(): void };
};
