import Phaser from 'phaser';

/**
 * 基础 Animal 类：封装通用方向/行走/攻击/AI 调度逻辑
 * 子类只需：
 *  - 提供 textureKey
 *  - 提供 frameMap: { walk:{down:{start,end}, up:{}, right:{}, left:{}}, attack:{...可选} }
 *  - 可覆写 chooseNextDirection() 自定义行为
 */
export class Animal {
  /** @param {Phaser.Scene} scene */
  constructor(scene, x, y, config) {
    this.scene = scene;
    this.textureKey = config.textureKey;
  // 允许两种格式：
  // 1) 直接提供 {group:{dir:{start,end}}}
  // 2) 行号格式 { _meta:{cols:<number>} , group:{dir:{row:<r>, length:<n>}} }
  this.frames = this._normalizeFrames(config.frames);
  this.hasAttack = !!(this.frames.attack && Object.keys(this.frames.attack).length);
    this.speed = config.speed ?? 40;
  this.attackChance = config.attackChance ?? 0.3; // idle 时尝试攻击概率
    this.changeInterval = config.changeInterval ?? 1200;
    this.postAttackCooldown = config.postAttackCooldown ?? 350;
  this.collisionCooldownMs = config.collisionCooldownMs ?? 250; // 碰撞后方向调整冷却，降低抖动
  this.lastCollisionTurnTime = 0;
  this.spawnTime = scene.time.now; // 每只动物的出生时间，用于 spawn grace 判定

    // 状态
    this.facing = 'down';
    this.lastFacing = 'down';
    this.attacking = false;
    this.nextAllowedMoveTime = 0;
    this.lastChange = 0;
    this.enableAI = true; // 可切换 AI 行走

    // 创建精灵
    this.sprite = scene.physics.add.sprite(x, y, this.textureKey, this.frames.walk.down.start);
    this.sprite.setDepth(1);
    this.sprite.setScale(config.scale ?? 3);

    // 绑定回调（放 sprite 上，便于调试）
    this.sprite.owner = this;

  this._buildAnimations();
  if (this.hasAttack) this._bindAttackCompleteEvents();
  }

  _normalizeFrames(src) {
    if (!src) return {};
    // 若存在 _meta.cols 且任一方向含 row 字段，则进行转换
    const cols = src._meta && src._meta.cols;
    const needsConvert = !!cols && Object.values(src).some(group => typeof group === 'object' && Object.values(group).some(v => v && v.row !== undefined));
    if (!needsConvert) return src; // 已是 start/end 结构
    const out = {};
    for (const [group, map] of Object.entries(src)) {
      if (group === '_meta') continue;
      out[group] = {};
      for (const [dir, def] of Object.entries(map)) {
        if (def.row === undefined) { out[group][dir] = def; continue; }
        const start = def.row * cols;
        const end = start + (def.length ?? def.len ?? 1) - 1;
        out[group][dir] = { start, end };
      }
    }
    return out;
  }

  _buildAnimations() {
    const anims = this.scene.anims;
    const prefix = this.textureKey;
    const buildDir = (group, loop, frameRate) => {
      if (!this.frames[group]) return;
      Object.entries(this.frames[group]).forEach(([dir, range]) => {
        const key = `${prefix}_${group}_${dir}`;
        if (anims.exists(key)) return;
        anims.create({
          key,
          frames: anims.generateFrameNumbers(this.textureKey, { start: range.start, end: range.end }),
          frameRate: frameRate,
          repeat: loop ? -1 : 0
        });
      });
    };
    buildDir('walk', true, 8);
    buildDir('attack', false, 6);
  }

  _bindAttackCompleteEvents() {
    if (!this.frames.attack) return;
    ['down','up','right','left'].forEach(dir => {
      const key = `${this.textureKey}_attack_${dir}`;
      this.sprite.on(`animationcomplete-${key}`, () => this._onAttackComplete());
    });
  }

  _onAttackComplete() {
    this.attacking = false;
    // 用 attackFacing (开始攻击的朝向) 回退
    const face = this.attackFacing || this.facing || this.lastFacing || 'down';
    this.facing = face;
    this.lastFacing = face;
    const first = this.frames.walk[face].start;
    this.sprite.setFrame(first);
    this.sprite.anims.stop();
    this.nextAllowedMoveTime = this.scene.time.now + this.postAttackCooldown;
  }

  triggerAttack(forcedFacing) {
    if (!this.hasAttack) return;
    if (this.attacking) return;
    if (!this.facing && this.lastFacing) this.facing = this.lastFacing;
    const face = forcedFacing || this.lastFacing || this.facing || 'down';
    this.attackFacing = face;
    this.facing = face;
    this.attacking = true;
    this.sprite.body.setVelocity(0,0);
    const key = `${this.textureKey}_attack_${face}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.anims.play(key, true);
    } else {
      this.attacking = false;
    }
  }

  chooseNextDirection() {
    // 默认随机：up,down,left,right,idle
    const dirs = ['up','down','left','right','idle'];
    return Phaser.Utils.Array.GetRandom(dirs);
  }

  stopAI() { this.enableAI = false; }
  startAI() { this.enableAI = true; }

  faceDirection(dir) {
    if (!this.frames.walk[dir]) return;
    this.facing = dir;
    this.lastFacing = dir;
    // 若存在行走动画，停在第一帧即可（不自动播放行走）
    const first = this.frames.walk[dir].start;
    this.sprite.anims.stop();
    this.sprite.setFrame(first);
  }

  // 碰撞后智能调整方向，避免双向同时反转造成“同步漂移”
  bumpAndTurn(other, dx, dy) {
    if (this.attacking) return;
    const now = this.scene.time.now;
    if (now - this.lastCollisionTurnTime < this.collisionCooldownMs) return; // 冷却内不重复调整

    // 根据相对位置与当前朝向选择一个新方向：
    // 1. 尝试沿最小重叠轴逃离；
    // 2. 若与当前方向相反会导致来回振荡，则以一定概率改为垂直方向；
    // 3. 确保不保持原地或继续朝向重叠中心。
    let newDir;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const primaryAxis = absDx > absDy ? 'x' : 'y';

    const rand = Math.random();
    if (primaryAxis === 'x') {
      // 水平挤压更大
      if (rand < 0.55) {
        newDir = dx > 0 ? 'right' : 'left'; // 远离对方中心
      } else {
        newDir = rand < 0.775 ? 'up' : 'down'; // 垂直逃逸
      }
    } else {
      // 垂直挤压更大
      if (rand < 0.55) {
        newDir = dy > 0 ? 'down' : 'up';
      } else {
        newDir = rand < 0.775 ? 'left' : 'right';
      }
    }

    // 若新方向与当前方向相同，尝试一个垂直/水平的不同方向，减少卡顿
    if (newDir === this.facing) {
      const altSets = {
        up: ['left','right'],
        down: ['left','right'],
        left: ['up','down'],
        right: ['up','down']
      };
      const alts = altSets[this.facing];
      if (alts) newDir = Phaser.Utils.Array.GetRandom(alts);
    }

    // 设定速度
    const body = this.sprite.body;
    body.setVelocity(0,0);
    const v = this.speed;
    switch (newDir) {
      case 'up': body.setVelocityY(-v); break;
      case 'down': body.setVelocityY(v); break;
      case 'left': body.setVelocityX(-v); break;
      case 'right': body.setVelocityX(v); break;
      default: return; // 未能决定方向
    }

    this.facing = newDir;
    this.lastFacing = newDir;
    const walkKey = `${this.textureKey}_walk_${newDir}`;
    if (this.scene.anims.exists(walkKey)) this.sprite.anims.play(walkKey, true);
    this.lastChange = now; // 推迟下一次 AI 随机
    this.lastCollisionTurnTime = now;
  }

  update(time) {
  // 已在攻击中或冷却中不改变
  if (this.attacking) return;
  // AI 关闭时只保持当前朝向，可响应外部 triggerAttack
  if (!this.enableAI) return;
    if (time < this.nextAllowedMoveTime) return;

    // 边界外拉回（不改变 lastFacing）
    const margin = 16 * (this.sprite.scale || 1);
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    if (this.sprite.x < margin) this.sprite.x = margin;
    if (this.sprite.x > w - margin) this.sprite.x = w - margin;
    if (this.sprite.y < margin) this.sprite.y = margin;
    if (this.sprite.y > h - margin) this.sprite.y = h - margin;

    if (time - this.lastChange < this.changeInterval) return;
    this.lastChange = time;

    const dir = this.chooseNextDirection();
    if (dir === 'idle') {
      // 进入 idle 不覆盖 lastFacing，只展示当前/最后方向第一帧
        const face = this.facing || this.lastFacing || 'down';
        this.idleFacing = face; // 记录本次 idle 朝向
        this.sprite.setFrame(this.frames.walk[face].start);
        if (this.hasAttack) this.triggerAttack(this.idleFacing);
      return;
    }

    // 移动
    const body = this.sprite.body;
    body.setVelocity(0,0);
    const v = this.speed;
    switch (dir) {
      case 'up': body.setVelocityY(-v); break;
      case 'down': body.setVelocityY(v); break;
      case 'left': body.setVelocityX(-v); break;
      case 'right': body.setVelocityX(v); break;
      default: return; // 未知方向
    }
    // 仅当非 idle 实际移动时更新朝向
    this.facing = dir;
    this.lastFacing = dir;
    const walkKey = `${this.textureKey}_walk_${dir}`;
    if (this.scene.anims.exists(walkKey)) this.sprite.anims.play(walkKey, true);
  }
}
