// AI对手系统
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Bicycle } from './motorcycle.js';

// 5个独特骑手档案：从菜鸟到BOSS
const RIDER_PROFILES = [
    {
        name: '新手小王', color: 0x66cc66,
        targetSpeed: 30, aggressiveness: 0.15,
        attackCooldown: 8, laneChangeFreq: 5,
        surgeMultiplier: 1.03, chaseBonus: 0,
    },
    {
        name: '铁腿张哥', color: 0x0066ff,
        targetSpeed: 40, aggressiveness: 0.4,
        attackCooldown: 6, laneChangeFreq: 3.5,
        surgeMultiplier: 1.06, chaseBonus: 0.02,
    },
    {
        name: '狂飙小李', color: 0xff6600,
        targetSpeed: 48, aggressiveness: 0.7,
        attackCooldown: 4, laneChangeFreq: 2,
        surgeMultiplier: 1.08, chaseBonus: 0.03,
    },
    {
        name: '幽灵老赵', color: 0xcc00cc,
        targetSpeed: 52, aggressiveness: 0.5,
        attackCooldown: 5, laneChangeFreq: 2.5,
        surgeMultiplier: 1.1, chaseBonus: 0.05,
    },
    {
        name: '死神阿修罗', color: 0xff0000,
        targetSpeed: 55, aggressiveness: 0.9,
        attackCooldown: 3, laneChangeFreq: 1.5,
        surgeMultiplier: 1.12, chaseBonus: 0.06,
    },
];

export class OpponentManager {
    constructor(scene, road) {
        this.scene = scene;
        this.road = road;
        this.opponents = [];
        this._createOpponents();
    }

    _createOpponents() {
        const count = Math.min(CONFIG.OPPONENT_COUNT, RIDER_PROFILES.length);
        for (let i = 0; i < count; i++) {
            const profile = RIDER_PROFILES[i];
            const moto = new Bicycle(this.scene, profile.color, false);

            // 初始位置：难度越高起始位置越前
            moto.distance = 5 + i * 4 + Math.random() * 5;
            moto.lateralOffset = (Math.random() - 0.5) * 1.2;

            // 根据骑手档案设置AI属性
            moto.ai = {
                name: profile.name,
                color: profile.color,
                targetSpeed: profile.targetSpeed,
                aggressiveness: profile.aggressiveness,
                attackCooldown: profile.attackCooldown,
                laneChangeFreq: profile.laneChangeFreq,
                surgeMultiplier: profile.surgeMultiplier,
                chaseBonus: profile.chaseBonus,
                laneChangeTimer: Math.random() * profile.laneChangeFreq,
                targetLane: moto.lateralOffset,
                attackTimer: profile.attackCooldown + Math.random() * 3,
                rubberBandFactor: 1.0,
                wasAheadOfPlayer: false,
                surgeTimer: 0,
            };
            moto.speed = profile.targetSpeed * 0.5;

            this.opponents.push(moto);
        }
    }

    update(dt, playerDistance, playerLateral, playerSpeed, camera) {
        // 找到玩家后方最近的AI，给予额外追赶动力
        let closestBehind = null;
        let closestBehindDist = Infinity;
        for (const opp of this.opponents) {
            if (opp.finished || opp.crashed) continue;
            const diff = playerDistance - opp.distance;
            if (diff > 0 && diff < closestBehindDist) {
                closestBehindDist = diff;
                closestBehind = opp;
            }
        }

        for (const opp of this.opponents) {
            if (opp.finished || opp.crashed) {
                opp.update(dt, this.road, camera);
                continue;
            }

            this._updateAI(opp, dt, playerDistance, playerLateral, playerSpeed);

            // 最近追赶者额外加压：确保能追上
            if (opp === closestBehind && closestBehindDist < 50) {
                const pressureBoost = playerSpeed * 1.05;
                if (opp.speed < pressureBoost) {
                    opp.speed += CONFIG.ACCELERATION * 0.5 * dt;
                }
            }

            opp.update(dt, this.road, camera);

            // 检查是否到达终点
            if (opp.distance >= CONFIG.RACE_DISTANCE) {
                opp.finished = true;
            }
        }
    }

    _updateAI(opp, dt, playerDist, playerLateral, playerSpeed) {
        const ai = opp.ai;

        // 减速debuff（被闪电击中）
        if (opp.slowTimer > 0) {
            opp.slowTimer -= dt;
            opp.speed = Math.min(opp.speed, CONFIG.MAX_SPEED * 0.4);
            // 仍然更新位置
            const meterPerSec = opp.speed / 3.6;
            opp.distance += meterPerSec * dt;
            return;
        }

        const distDiff = opp.distance - playerDist; // 正=AI在前，负=AI在后
        const isAhead = distDiff > 0;

        // === 1. 被超越冲刺检测 ===
        // 玩家刚刚超过这个AI，触发冲刺
        if (ai.wasAheadOfPlayer && !isAhead) {
            ai.surgeTimer = 2 + ai.aggressiveness * 4;
        }
        ai.wasAheadOfPlayer = isAhead;

        // 冲刺计时器递减
        if (ai.surgeTimer > 0) {
            ai.surgeTimer -= dt;
        }

        // === 2. 非对称橡皮筋 ===
        if (isAhead) {
            // AI在玩家前方：越远越慢，保证玩家能追上
            if (distDiff > 80) {
                ai.rubberBandFactor = 0.75;
            } else if (distDiff > 40) {
                ai.rubberBandFactor = 0.88;
            } else {
                ai.rubberBandFactor = THREE.MathUtils.lerp(ai.rubberBandFactor, 0.95, dt * 0.5);
            }
        } else {
            // AI在玩家后方：距离越远追越快
            ai.rubberBandFactor = THREE.MathUtils.lerp(ai.rubberBandFactor, 1.0, dt * 0.5);
        }

        // === 3. 速度计算 ===
        let desiredSpeed = ai.targetSpeed * ai.rubberBandFactor;

        if (!isAhead) {
            // 核心追赶逻辑：距离成正比的超速追赶
            // 落后0m=102%, 30m=106%, 60m=110%, 100m+=115%
            const behindDist = Math.abs(distDiff);
            const catchUpRatio = 1.02 + (ai.chaseBonus || 0) + Math.min(behindDist / 250, 0.13);
            const chaseSpd = playerSpeed * catchUpRatio;
            desiredSpeed = Math.max(desiredSpeed, chaseSpd);
        }

        // 被超越冲刺：短暂强力加速试图反超
        if (ai.surgeTimer > 0) {
            const surgeBoost = playerSpeed * (ai.surgeMultiplier || 1.1);
            desiredSpeed = Math.max(desiredSpeed, surgeBoost);
        }

        // 自然波动
        const speedVariation = Math.sin(Date.now() * 0.001 + opp.distance * 0.01) * 4;
        desiredSpeed += speedVariation;

        if (opp.speed < desiredSpeed) {
            opp.speed += CONFIG.ACCELERATION * 0.8 * dt;
        } else {
            opp.speed -= CONFIG.FRICTION * dt;
        }
        opp.speed = THREE.MathUtils.clamp(opp.speed, 0, CONFIG.MAX_SPEED * 1.2);

        // 前进
        const meterPerSec = opp.speed / 3.6;
        opp.distance += meterPerSec * dt;

        // 车道切换：频率由骑手性格决定
        ai.laneChangeTimer -= dt;
        if (ai.laneChangeTimer <= 0) {
            ai.laneChangeTimer = ai.laneChangeFreq * (0.8 + Math.random() * 0.4);
            ai.targetLane = (Math.random() - 0.5) * 1.2;

            // 如果靠近玩家，根据攻击性决定是否逼近
            if (Math.abs(opp.distance - playerDist) < 15 && Math.random() < ai.aggressiveness) {
                ai.targetLane = playerLateral + (Math.random() - 0.5) * 0.3;
            }
        }

        // 平滑横向移动
        const lateralSpeed = 0.8;
        const diff = ai.targetLane - opp.lateralOffset;
        opp.lateralOffset += Math.sign(diff) * Math.min(Math.abs(diff), lateralSpeed * dt);
        opp.lateralOffset = THREE.MathUtils.clamp(opp.lateralOffset, -0.95, 0.95);

        // 倾斜
        opp.leanAngle = THREE.MathUtils.lerp(opp.leanAngle, diff * 2, dt * 3);

        // AI攻击逻辑：冷却由骑手性格决定
        ai.attackTimer -= dt;
        if (ai.attackTimer <= 0 && Math.abs(opp.distance - playerDist) < CONFIG.ATTACK_RANGE) {
            const lateralDist = Math.abs(opp.lateralOffset - playerLateral);
            if (lateralDist < 0.4 && lateralDist > 0.05) {
                const side = playerLateral > opp.lateralOffset ? 1 : -1;
                opp.startAttack(side);
                ai.attackTimer = ai.attackCooldown * (0.8 + Math.random() * 0.4);
            } else {
                ai.attackTimer = 1.5;
            }
        }
    }

    getOpponents() {
        return this.opponents;
    }

    dispose() {
        for (const opp of this.opponents) {
            opp.dispose();
        }
        this.opponents = [];
    }
}
