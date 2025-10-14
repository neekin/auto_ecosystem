import { Animal } from './animal';

export class Pig extends Animal {
  constructor(scene, x, y) {
    super(scene, x, y, {
      textureKey: 'pig',
      speed: 45,
      attackChance: 0.45,
      changeInterval: 1200,
      postAttackCooldown: 350,
      scale: 3,
      // 行号格式：假设整张 spritesheet 每行 4 列（行走段）+ 攻击段每行 3 有效帧但仍占 4 列宽度；若后续确认列数不同，调整 _meta.cols
      frames: {
        _meta: { cols: 4 },
        walk: {
          down:  { row: 0, length: 4 },
          up:    { row: 1, length: 4 },
          right: { row: 2, length: 4 },
          left:  { row: 3, length: 4 }
        },
        attack: {
          down:  { row: 4, length: 3 },
                    up:    { row: 5, length: 3 },
          right: { row: 6, length: 3 },

          left:  { row: 7, length: 3 }
        }
      }
    });
  }
}
