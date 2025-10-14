import { Animal } from './animal';

export class Pig extends Animal {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y
   * @param {object} opts { variant: 'wild' | 'tame', speed?, scale?, attackChance? }
   * variant: 'wild' 有攻击帧; 'tame' 不包含攻击帧（行为与 Sheep 类似）
   */
  constructor(scene, x, y, opts = {}) {
    const variant = opts.variant || 'wild';
    const baseFrames = {
      _meta: { cols: 4 },
      walk: {
        down:  { row: 0, length: 4 },
        up:    { row: 1, length: 4 },
        right: { row: 2, length: 4 },
        left:  { row: 3, length: 4 }
      }
    };
    if (variant === 'wild') {
      baseFrames.attack = {
        down:  { row: 4, length: 3 },
        up:    { row: 5, length: 3 },
        right: { row: 6, length: 3 },
        left:  { row: 7, length: 3 }
      };
    }
    super(scene, x, y, {
      textureKey: 'pig',
      speed: opts.speed ?? 45,
      attackChance: opts.attackChance ?? 0.45,
      changeInterval: 1200,
      postAttackCooldown: 350,
      scale: opts.scale ?? 3,
      frames: baseFrames
    });
    this.variant = variant;
  }
}
