// 战斗系统
import { CONFIG } from './config.js';

export class CombatSystem {
    constructor(comboTimeout = 3.0, playerDamageReduction = 1.0, playerAttackMult = 1.0) {
        this.hitEffects = [];
        this.playerHit = false;
        this.playerDealtHit = false;
        this.playerDamageReduction = playerDamageReduction; // 玩家受伤倍率（越低越少伤害）
        this.playerAttackMult = playerAttackMult; // 玩家攻击倍率

        // 连击系统
        this.comboCount = 0;
        this.comboTimer = 0;
        this.comboTimeout = comboTimeout; // 秒内再次命中维持连击
        this.comboDamageBonus = 0; // 额外伤害
        this.comboDecayTimer = 0;  // 连击衰减计时器（每X秒减少1）
        this.comboDecayInterval = 2.0; // 每2秒衰减1点连击
        this.lastHitOpponents = []; // 本帧被玩家命中的对手列表
    }

    update(dt, player, opponents) {
        this.playerHit = false;
        this.playerDealtHit = false;
        this.lastHitOpponents = []; // 重置本帧命中列表

        // 连击衰减机制：5秒内不命中，连击数逐渐下降
        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) {
                // 开始衰减阶段
                this.comboDecayTimer += dt;
                if (this.comboDecayTimer >= this.comboDecayInterval && this.comboCount > 0) {
                    this.comboCount--;
                    this.comboDamageBonus = Math.max(0, this.comboCount * 8);
                    this.comboDecayTimer = 0;
                }
            }
        } else {
            // 连击计时器已耗尽，开始衰减阶段
            if (this.comboCount > 0) {
                this.comboDecayTimer += dt;
                if (this.comboDecayTimer >= this.comboDecayInterval) {
                    this.comboCount = Math.max(0, this.comboCount - 1);
                    this.comboDamageBonus = Math.max(0, this.comboCount * 8);
                    this.comboDecayTimer = 0; // 重置以进行下一轮衰减
                }
            } else {
                this.comboDecayTimer = 0;
            }
        }

        // 更新击中特效
        for (let i = this.hitEffects.length - 1; i >= 0; i--) {
            this.hitEffects[i].timer -= dt;
            if (this.hitEffects[i].timer <= 0) {
                this.hitEffects.splice(i, 1);
            }
        }

        // 玩家攻击对手（在整个攻击动画窗口内检测）
        if (player.isAttacking && player.attackTimer > 0) {
            for (const opp of opponents) {
                if (opp.crashed || opp.finished) continue;
                if (this._checkAttackHit(player, opp, player.attackSide)) {
                    // 连击加成（增强：每连击+8伤害，最多+40）
                    this.comboCount++;
                    this.comboTimer = this.comboTimeout;
                    this.comboDamageBonus = Math.min(this.comboCount * 8, 40);
                    const totalDamage = Math.floor((CONFIG.ATTACK_DAMAGE + this.comboDamageBonus) * this.playerAttackMult);

                    opp.takeDamage(totalDamage, player.attackSide);

                    let hitText = `-${totalDamage}`;
                    if (this.comboCount >= 2) {
                        hitText = `${this.comboCount}连击! -${totalDamage}`;
                    }
                    this.hitEffects.push({
                        position: opp.getWorldPosition(),
                        timer: 0.5,
                        text: hitText
                    });
                    this.lastHitOpponents.push(opp); // 记录被命中的对手
                    player.attackTimer = 0; // 重置计时器，停止后续检测
                    this.playerDealtHit = true;
                    break;
                }
            }
        }

        // 对手攻击玩家（在整个攻击动画窗口内检测）
        for (const opp of opponents) {
            if (opp.crashed || opp.finished) continue;
            if (opp.isAttacking && opp.attackTimer > 0) {
                if (this._checkAttackHit(opp, player, opp.attackSide)) {
                    player.takeDamage(
                        Math.floor(CONFIG.ATTACK_DAMAGE * 0.4 * this.playerDamageReduction),
                        opp.attackSide
                    );
                    this.hitEffects.push({
                        position: player.getWorldPosition(),
                        timer: 0.3,
                        text: '受击!'
                    });
                    opp.attackTimer = 0; // 重置计时器
                    this.playerHit = true;
                    // 被击中减少连击（从清零改为减3，保留部分积累）
                    this.comboCount = Math.max(0, this.comboCount - 3);
                    this.comboDamageBonus = Math.max(0, this.comboCount * 8);
                    // 重置衰减计时器
                    this.comboTimer = this.comboTimeout;
                    this.comboDecayTimer = 0;
                }
            }
        }

        // 对手之间碰撞（简单推挤）
        for (let i = 0; i < opponents.length; i++) {
            for (let j = i + 1; j < opponents.length; j++) {
                this._handleCollision(opponents[i], opponents[j], dt);
            }
            // 对手和玩家碰撞
            this._handleCollision(opponents[i], player, dt);
        }
    }

    _checkAttackHit(attacker, target, side) {
        // 检查目标是否在攻击者前方（前方判定）
        const aheadDist = target.distance - attacker.distance;
        if (aheadDist <= 0) return false; // 目标在后方或同一位置，无法命中

        // 检查纵向距离
        const distAlong = Math.abs(aheadDist);
        if (distAlong > CONFIG.ATTACK_RANGE) return false;

        const lateralDiff = target.lateralOffset - attacker.lateralOffset;
        // lateralDiff > 0: 目标在右侧，对应 side=1 (右拳)
        // lateralDiff < 0: 目标在左侧，对应 side=-1 (左拳)
        if (side > 0 && lateralDiff < 0) return false;
        if (side < 0 && lateralDiff > 0) return false;

        const lateralDist = Math.abs(lateralDiff);
        // 扩大判定：0.35 → 0.5，让普通攻击更容易命中
        return lateralDist < 0.5 && lateralDist > 0.02;
    }

    _handleCollision(a, b, dt) {
        if (a.crashed || b.crashed) return;

        const distAlong = Math.abs(a.distance - b.distance);
        if (distAlong > 2) return;

        const lateralDist = Math.abs(a.lateralOffset - b.lateralOffset);
        if (lateralDist < 0.2) {
            // 推挤：将两者横向分开（方向由初始相对位置决定）
            const pushDir = Math.sign(a.lateralOffset - b.lateralOffset) || 1;
            a.lateralOffset += pushDir * dt * 0.5;
            b.lateralOffset -= pushDir * dt * 0.5;

            // 碰撞减速
            const avgSpeed = (a.speed + b.speed) / 2;
            a.speed = a.speed * 0.98 + avgSpeed * 0.02;
            b.speed = b.speed * 0.98 + avgSpeed * 0.02;
        }
    }

    getHitEffects() {
        return this.hitEffects;
    }

    getLastHitOpponents() {
        return this.lastHitOpponents;
    }
}
