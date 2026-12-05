// avatar-material: how an avatar's own material (whatever the file or the glTF loader made) is drawn in the plaza.
// Lambert, lit like the rest of the world, plus a small self-light so the player's body never drops to a black silhouette.
import * as THREE from "three/webgpu";

/** Share of its own colour an avatar gives back without any light (0 = none). The plaza's lights are physically scaled
 * (a surface shows about albedo × light / π), and a world may set its ambient light low or park the sun behind a wall:
 * in a world with ambient 0.35 and the player in the shade the avatar was drawn at 0/255 (median of its pixels), even with
 * a brightened texture. With 0.5 of its own texture added as emission the same pixels read 33/255 (90th percentile 85),
 * a dark robe with its trim visible; in full sun nothing washes out (checked by eye, see the pull request).
 * It costs no texture memory and no draw call: the emissive map IS the colour map (one more cached read per avatar
 * pixel; avatars are capped by device class, 12 on a phone). */
export const AUTOLUZ = 0.5;

/** The Lambert material that stands for `viejo` (anything with a colour and maybe a map): its colour, colour map,
 * transparency and side are kept, and `AUTOLUZ` of the same colour and map is its emission. */
export function materialAvatar(viejo: THREE.Material): THREE.MeshLambertMaterial {
  const b = viejo as THREE.MeshBasicMaterial;
  const color = b.color ? b.color.clone() : new THREE.Color(0xffffff);
  return new THREE.MeshLambertMaterial({
    map: b.map ?? null, color, emissive: color.clone().multiplyScalar(AUTOLUZ), emissiveMap: b.map ?? null,
    transparent: b.transparent, opacity: b.opacity, alphaTest: b.alphaTest, side: b.side, name: b.name,
  });
}
