// NPC placeholder — replaced by the real camp guardian once the world renders.
import * as THREE from '../vendor/three.module.min.js';

export class NPC {
  constructor(scene, field, camera, player, ui) {
    this.root = new THREE.Group();
    this.root.visible = false;
  }
  update() {}
  interact() { return null; }
  choose() { return null; }
}
