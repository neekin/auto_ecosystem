import Phaser from "phaser";
import { Pig } from './entities/pig';

// 主场景：加载并展示一只会随机行走的猪
class MainScene extends Phaser.Scene {
  constructor() {
    super('MainScene');
  }

  preload() {
    // 载入猪的 spritesheet （假设单帧大小 16x16）
    // 请把 Pig.png 放到 Rails 的 public 根目录下 (public/Pig.png)
    // 或 public/images/Pig.png 然后把路径改成 '/images/Pig.png'
  const pigPath = (window.ASSETS && window.ASSETS.pig) ? window.ASSETS.pig : '/Pig.png';
  this.load.spritesheet('pig', pigPath, { frameWidth: 16, frameHeight: 16 });
  }

  create() {
    this.add.text(400, 20, 'Pig Wandering AI', { fontSize: '18px', color: '#ffffff' }).setOrigin(0.5, 0);

    // 实例化 Pig (内部已创建动画 / AI 参数)
    this.pig = new Pig(this, 400, 300);
  // 暂停 AI 行走，便于单独测试攻击方向（需要恢复时调用 this.pig.startAI()）
  this.pig.startAI();

    // 空格键强制立即攻击：使用最近一次 idleFacing 或 lastFacing
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.spaceKey.on('down', () => {
      if (!this.pig) return;
      const face = this.pig.idleFacing || this.pig.lastFacing || this.pig.facing || 'down';
      this.pig.triggerAttack(face);
    });

    // 方向键：仅改变朝向（静止帧），不启动行走
    this.cursors = this.input.keyboard.createCursorKeys();
  }

  update(time) {
    // 委托给实体
    if (this.pig) this.pig.update(time);

    if (this.pig && this.cursors) {
      if (Phaser.Input.Keyboard.JustDown(this.cursors.left))  this.pig.faceDirection('left');
      else if (Phaser.Input.Keyboard.JustDown(this.cursors.right)) this.pig.faceDirection('right');
      else if (Phaser.Input.Keyboard.JustDown(this.cursors.up))    this.pig.faceDirection('up');
      else if (Phaser.Input.Keyboard.JustDown(this.cursors.down))  this.pig.faceDirection('down');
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
