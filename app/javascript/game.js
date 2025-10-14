import Phaser from "phaser";
import { Pig } from './entities/pig';
import { Sheep } from './entities/sheep';
import { Chick } from './entities/chick';
import { Chicken } from './entities/chicken';
// 若将来添加 Boar / Wolf 等，直接在此 import 对应类即可
// 主场景：加载并展示一只会随机行走的猪
class MainScene extends Phaser.Scene {
  constructor() {
    super('MainScene');
  }

  preload() {
    // 通用：从 meta sprite-map 里动态加载所有键，减少硬编码
    const mapMeta = document.querySelector("meta[name='sprite-map']");
    if (!mapMeta) {
      console.warn('[sprites] meta[name="sprite-map"] not found');
      return;
    }
    this.spriteMap = JSON.parse(mapMeta.content);
    Object.entries(this.spriteMap).forEach(([key, url]) => {
      this.load.spritesheet(key, url, { frameWidth: 16, frameHeight: 16 });
    });
  }

  create() {
    this.animals = [];
    this.spawnGraceMs = 800; // 出生后忽略碰撞的宽限时间
    this.sceneStartTime = this.time.now;

    // 工厂：根据 kind 生成对应实例
    const factory = (kind, x, y, extra = {}) => {
      let instance;
      switch (kind) {
        case 'pig': instance = new Pig(this, x, y, extra); break;
        case 'sheep': instance = new Sheep(this, x, y); break;
        case 'chicken': instance = new Chicken(this, x, y); break;
        case 'chick': instance = new Chick(this, x, y); break;
        // case 'boar': instance = new Boar(this, x, y); break;
        default:
          console.warn('[factory] unknown animal kind:', kind);
          return null;
      }
      instance.startAI();
      this.animals.push(instance);
      return instance;
    };

    // 生成计划：可根据需要动态扩展 / 从服务器下发
    const spawnPlan = [
      { kind: 'pig',     x: 400, y: 300, variant: 'wild' },
      { kind: 'pig',     x: 430, y: 300, variant: 'tame' },
      { kind: 'pig',     x: 460, y: 300, variant: 'wild' },
      { kind: 'pig',     x: 490, y: 300, variant: 'tame' },
      { kind: 'pig',     x: 520, y: 300, variant: 'wild' },
      { kind: 'sheep',   x: 200, y: 300 },
      { kind: 'chicken', x: 600, y: 300 },
      { kind: 'chick',   x: 650, y: 300 }
    ];
    spawnPlan.forEach(s => {
      const { kind, x, y, ...extra } = s;
      factory(kind, x, y, extra);
    });

    // 创建一个 Physics Group 以便统一碰撞检测
    this.animalGroup = this.physics.add.group(this.animals.map(a => a.sprite));
    // 相互碰撞时调用各自的 bumpAndTurn
    this.physics.add.collider(this.animalGroup, this.animalGroup, (obj1, obj2) => {
      const now = this.time.now;
      const a1 = obj1.owner;
      const a2 = obj2.owner;
      if (!a1 || !a2) return;
      // per-animal 出生宽限：任一还在宽限期则忽略
      if (now - a1.spawnTime < this.spawnGraceMs || now - a2.spawnTime < this.spawnGraceMs) return;
      const dx = obj2.x - obj1.x;
      const dy = obj2.y - obj1.y;
      // 为避免完全对称同时反应，只有其中一方主导（例如 x+y 更小的 sprite）
      const leader = (obj1.x + obj1.y) <= (obj2.x + obj2.y) ? a1 : a2;
      const follower = leader === a1 ? a2 : a1;
      leader.bumpAndTurn(follower, dx, dy);
      // follower 只在与 leader 朝向一致时做一个小概率调整，降低同步漂移
      if (Math.random() < 0.25) follower.bumpAndTurn(leader, -dx, -dy);
    });
  }

  update(time) {
    if (!this.animals) return;
    for (let i = 0; i < this.animals.length; i++) {
      this.animals[i].update(time);
    }
  }
}

// Phaser 配置
const config = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  parent: 'phaser-game',
  backgroundColor: '#1d1d1d',
  physics: {
    default: 'arcade',
    arcade: { debug: false, gravity: { y: 0 } }
  },
  scene: [MainScene]
};

let gameInstance = null;
export function startPhaserGame() {
  if (gameInstance) return gameInstance;
  gameInstance = new Phaser.Game(config);
  return gameInstance;
}

if (import.meta && import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => {
    if (gameInstance) {
      gameInstance.destroy(true);
      gameInstance = null;
    }
  });
}
