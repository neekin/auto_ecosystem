import { Animal } from './animal';

export class Sheep extends Animal {
  constructor(scene, x, y) {
    super(scene, x, y, {
      textureKey: 'sheep',
      speed: 35,
      scale: 2.5,
      frames: {
        _meta: { cols: 4 },
        walk: {
          down:  { row:0, length:4 },
          up:    { row:1, length:4 },
          right: { row:2, length:4 },
          left:  { row:3, length:4 }
        }
        // 没有 attack
      }
    });
  }
}