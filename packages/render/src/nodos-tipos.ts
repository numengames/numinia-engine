// nodos-tipos: type-only helpers for the TSL node graphs the drawing files build (D1, strict types). Nothing here exists at
// runtime (the file is erased when types are stripped). The aliases name the GENERIC node of each shader type: the
// `ReturnType<typeof float>` form pins the node to one concrete class (`VarNode<"float", ConvertNode<"float">>`) and then
// rejects every other float expression that three's typings otherwise accept.
import type * as THREE from "three/webgpu";

/** A shader float / vec2 / vec3 / vec4 expression. */
export type NodoF = THREE.Node<"float">;
export type NodoV2 = THREE.Node<"vec2">;
export type NodoV3 = THREE.Node<"vec3">;
export type NodoV4 = THREE.Node<"vec4">;

/** The Lambert node material, with the emissive input every node material has at runtime but its typings only declare on the standard one. */
export type LambertEmisivo = THREE.MeshLambertNodeMaterial & { emissiveNode: THREE.Node | null };

/** A matrix node's row accessor: `element(i)` exists on every array-like node at runtime, but three's typings do not declare it for `mat4`. */
export type ConFila = { element(i: number): THREE.Node<"vec4"> };
