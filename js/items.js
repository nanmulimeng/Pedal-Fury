// 道具系统
import * as THREE from 'three';
import { CONFIG } from './config.js';

// 道具类型
const ITEM_TYPES = [
    { id: 'speed', name: '极速冲刺', color: 0x00ccff, emoji: '⚡', weight: 22 },
    { id: 'shield', name: '防护罩', color: 0x44ff44, emoji: '🛡️', weight: 18 },
    { id: 'banana', name: '香蕉皮', color: 0xffdd00, emoji: '🍌', weight: 18 },
    { id: 'lightning', name: '闪电', color: 0xffff00, emoji: '⚡', weight: 14 },
    { id: 'oil', name: '油瓶', color: 0x333333, emoji: '🛢️', weight: 14 },
    { id: 'spring', name: '弹簧', color: 0xff8800, emoji: '🔩', weight: 10 },
    { id: 'magnet', name: '磁铁', color: 0xff0044, emoji: '🧲', weight: 4 },
];

function randomItem() {
    const totalWeight = ITEM_TYPES.reduce((s, t) => s + t.weight, 0);
    let r = Math.random() * totalWeight;
    for (const item of ITEM_TYPES) {
        r -= item.weight;
        if (r <= 0) return item;
    }
    return ITEM_TYPES[0];
}

// 排除特定道具的随机选择（用于冷却时替换）
function randomItemExcluding(excludeId) {
    const available = ITEM_TYPES.filter(t => t.id !== excludeId);
    const totalWeight = available.reduce((s, t) => s + t.weight, 0);
    let r = Math.random() * totalWeight;
    for (const item of available) {
        r -= item.weight;
        if (r <= 0) return item;
    }
    return available[0];
}

export class ItemSystem {
    constructor(scene, road) {
        this.scene = scene;
        this.road = road;
        this.boxes = [];
        this.droppedTraps = []; // 玩家/AI扔出的香蕉皮
        this.oilSpills = [];    // 油污区域
        this.lightningCooldown = 0; // 闪电道具冷却
        this._createItemBoxes();
    }

    // 辅助函数：创建带卡通描边的Mesh（克隆材质以避免污染）
    _createToonMesh(geometry, material) {
        // 克隆材质以避免修改原始材质
        const clonedMat = material.clone();
        clonedMat.polygonOffset = true;
        clonedMat.polygonOffsetFactor = 1;
        clonedMat.polygonOffsetUnits = 1;
        const mesh = new THREE.Mesh(geometry, clonedMat);
        const edgesGeo = new THREE.EdgesGeometry(geometry, 15);
        const edgesMat = new THREE.LineBasicMaterial({ color: 0x000000 });
        const edges = new THREE.LineSegments(edgesGeo, edgesMat);
        mesh.add(edges);
        return mesh;
    }

    _createItemBoxes() {
        const boxGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9); // 放大一点

        for (let i = 0; i < CONFIG.ITEM_BOX_COUNT; i++) {
            // 均匀分布在赛道上（避开起点和终点，前200米不投放道具）
            const dist = 200 + (i / CONFIG.ITEM_BOX_COUNT) * (CONFIG.RACE_DISTANCE - 350);
            const lateralOffset = (Math.random() - 0.5) * 1.2;

            const pos = this.road.getPointAt(dist);
            const normal = this.road.getNormalAt(dist);
            if (!pos || !normal) continue;

            const lateralPos = lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);

            // 彩虹旋转道具箱带粗描边
            const mat = new THREE.MeshToonMaterial({
                color: 0xffcc00,
                emissive: 0x332200,
            });
            const mesh = this._createToonMesh(boxGeo, mat);
            mesh.position.set(
                pos.x + normal.x * lateralPos,
                pos.y + 1.0,
                pos.z + normal.z * lateralPos
            );
            
            // 问号装饰（用圆柱组合成卡通问号的近似）
            const qGroup = new THREE.Group();
            const qMat = new THREE.MeshToonMaterial({ color: 0xffffff });
            
            // 问号主体（半环）
            const qTop = this._createToonMesh(new THREE.TorusGeometry(0.2, 0.08, 8, 16, Math.PI), qMat);
            qTop.position.set(0, 0.8, 0);
            qGroup.add(qTop);
            
            // 问号下半身
            const qMid = this._createToonMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8), qMat);
            qMid.position.set(0.2, 0.6, 0);
            qGroup.add(qMid);
            
            // 问号点
            const qDot = this._createToonMesh(new THREE.SphereGeometry(0.1, 8, 8), qMat);
            qDot.position.set(0.2, 0.3, 0);
            qGroup.add(qDot);

            mesh.add(qGroup);
            this.scene.add(mesh);

            this.boxes.push({
                mesh,
                distance: dist,
                lateralOffset,
                baseY: pos.y + 1.0,
                active: true,
                respawnTimer: 0,
            });
        }
    }

    update(dt, playerDistance, playerLateral, player, opponents) {
        // 道具冷却更新
        if (this.lightningCooldown > 0) {
            this.lightningCooldown -= dt;
        }

        // 旋转和浮动动画
        for (const box of this.boxes) {
            if (box.active) {
                box.mesh.rotation.y += dt * 2;
                box.mesh.position.y = box.baseY + Math.sin(Date.now() * 0.003 + box.distance) * 0.3;
                box.mesh.visible = true;
            } else {
                box.mesh.visible = false;
                box.respawnTimer -= dt;
                if (box.respawnTimer <= 0) {
                    box.active = true;
                }
            }
        }

        // 更新掉落的陷阱
        for (let i = this.droppedTraps.length - 1; i >= 0; i--) {
            const trap = this.droppedTraps[i];
            trap.life -= dt;
            trap.mesh.rotation.y += dt * 3;
            if (trap.life <= 0) {
                this.scene.remove(trap.mesh);
                this.droppedTraps.splice(i, 1);
            }
        }

        // 更新油污区域
        for (let i = this.oilSpills.length - 1; i >= 0; i--) {
            const spill = this.oilSpills[i];
            spill.life -= dt;
            spill.mesh.rotation.y += dt * 0.5;
            if (spill.life <= 0) {
                this.scene.remove(spill.mesh);
                this.oilSpills.splice(i, 1);
            }
        }

        return { playerPickup: null, trapsHit: [] };
    }

    // 检查玩家是否拾取道具箱（支持磁铁吸引）
    checkPickup(playerDistance, playerLateral, magnetActive = false) {
        const pickupRange = magnetActive ? 3.0 : 0.4; // 磁铁激活时扩大拾取范围
        const pickupDist = magnetActive ? 4.0 : 3.0;   // 磁铁激活时扩大纵向范围

        for (const box of this.boxes) {
            if (!box.active) continue;
            const distAlong = Math.abs(box.distance - playerDistance);
            if (distAlong < pickupDist) {
                const latDist = Math.abs(box.lateralOffset - playerLateral);
                if (latDist < pickupRange) {
                    box.active = false;
                    box.respawnTimer = CONFIG.ITEM_RESPAWN_TIME;

                    // 闪电冷却时排除闪电道具
                    if (this.lightningCooldown > 0) {
                        return randomItemExcluding('lightning');
                    }
                    return randomItem();
                }
            }
        }
        return null;
    }

    // 检查是否踩到掉落的陷阱（排除道具掉落）
    checkTrapHit(distance, lateral) {
        for (let i = this.droppedTraps.length - 1; i >= 0; i--) {
            const trap = this.droppedTraps[i];
            // 跳过道具掉落（这些是供拾取的，不是陷阱）
            if (trap.isItemDrop) continue;
            const distAlong = Math.abs(trap.distance - distance);
            if (distAlong < 2) {
                const latDist = Math.abs(trap.lateralOffset - lateral);
                if (latDist < 0.3) {
                    this.scene.remove(trap.mesh);
                    this.droppedTraps.splice(i, 1);
                    return true;
                }
            }
        }
        return false;
    }

    // 检查是否拾取到掉落的道具（用于道具雨事件）
    checkItemDropPickup(distance, lateral) {
        for (let i = this.droppedTraps.length - 1; i >= 0; i--) {
            const trap = this.droppedTraps[i];
            if (!trap.isItemDrop) continue;
            const distAlong = Math.abs(trap.distance - distance);
            if (distAlong < 3) {
                const latDist = Math.abs(trap.lateralOffset - lateral);
                if (latDist < 0.5) {
                    const item = trap.itemData;
                    this.scene.remove(trap.mesh);
                    this.droppedTraps.splice(i, 1);
                    return item;
                }
            }
        }
        return null;
    }

    // 在路上放置香蕉皮
    dropBanana(distance, lateral) {
        const pos = this.road.getPointAt(distance);
        const normal = this.road.getNormalAt(distance);
        if (!pos || !normal) return;

        const lateralPos = lateral * (CONFIG.ROAD_WIDTH / 2 - 1);

        // 卡通化大香蕉皮模型
        const group = new THREE.Group();
        const peelGeo = new THREE.CylinderGeometry(0.08, 0.25, 0.9, 6);
        const peelMat = new THREE.MeshToonMaterial({ color: 0xffdd00 });

        // 香蕉皮瓣
        for (let i = 0; i < 4; i++) {
            const peel = this._createToonMesh(peelGeo, peelMat);
            peel.rotation.z = Math.PI * 0.45;
            peel.rotation.y = (i / 4) * Math.PI * 2;
            peel.position.set(Math.cos(peel.rotation.y) * 0.3, 0.1, Math.sin(peel.rotation.y) * 0.3);
            group.add(peel);
        }

        // 中心深色部分
        const coreGeo = new THREE.SphereGeometry(0.2, 6, 6);
        const coreMat = new THREE.MeshToonMaterial({ color: 0x886600 });
        const core = this._createToonMesh(coreGeo, coreMat);
        core.position.y = 0.2;
        group.add(core);

        group.position.set(
            pos.x + normal.x * lateralPos,
            pos.y + 0.05,
            pos.z + normal.z * lateralPos
        );
        // 放大一点
        group.scale.setScalar(1.2);
        this.scene.add(group);

        this.droppedTraps.push({
            mesh: group,
            distance,
            lateralOffset: lateral,
            life: 30, // 30秒后消失
        });
    }

    // 创建油污区域（替代原来的油瓶实现）
    createOilSpill(distance, lateral) {
        const pos = this.road.getPointAt(distance);
        const normal = this.road.getNormalAt(distance);
        if (!pos || !normal) return;

        const lateralPos = lateral * (CONFIG.ROAD_WIDTH / 2 - 1);

        // 油污视觉效果：黑色镜面圆形区域
        const group = new THREE.Group();

        // 油污主体（扁平椭圆）
        const oilGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.02, 16);
        const oilMat = new THREE.MeshToonMaterial({
            color: 0x1a1a1a,
            transparent: true,
            opacity: 0.8,
        });
        const oil = this._createToonMesh(oilGeo, oilMat);
        oil.rotation.x = Math.PI / 2;
        oil.position.y = 0.01;
        group.add(oil);

        // 彩虹油污光泽效果（多层半透明圆环）
        const shimmerColors = [0xff4444, 0x44ff44, 0x4444ff, 0xffff44];
        for (let i = 0; i < 4; i++) {
            const ringGeo = new THREE.RingGeometry(0.2 + i * 0.15, 0.25 + i * 0.15, 16);
            const ringMat = new THREE.MeshBasicMaterial({
                color: shimmerColors[i],
                transparent: true,
                opacity: 0.2,
                side: THREE.DoubleSide,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.02;
            group.add(ring);
        }

        group.position.set(
            pos.x + normal.x * lateralPos,
            pos.y + 0.02,
            pos.z + normal.z * lateralPos
        );
        group.scale.setScalar(1.5);
        this.scene.add(group);

        this.oilSpills.push({
            mesh: group,
            distance,
            lateralOffset: lateral,
            life: CONFIG.OIL_SPILL_DURATION,
        });
    }

    // 检查是否经过油污区域
    checkOilSpillHit(distance, lateral) {
        for (const spill of this.oilSpills) {
            const distAlong = Math.abs(spill.distance - distance);
            if (distAlong < 2) {
                const latDist = Math.abs(spill.lateralOffset - lateral);
                if (latDist < CONFIG.OIL_SPILL_WIDTH) {
                    return true;
                }
            }
        }
        return false;
    }

    // 闪电是否在冷却中
    isLightningOnCooldown() {
        return this.lightningCooldown > 0;
    }

    // 触发闪电冷却
    triggerLightningCooldown() {
        this.lightningCooldown = CONFIG.ITEM_LIGHTNING_COOLDOWN;
    }

    // 获取闪电冷却剩余时间
    getLightningCooldownRemaining() {
        return this.lightningCooldown;
    }

    // 在指定位置掉落随机道具（用于道具雨事件）
    dropRandomItemAhead(distance, lateral) {
        const pos = this.road.getPointAt(distance);
        const normal = this.road.getNormalAt(distance);
        if (!pos || !normal) return;

        const lateralPos = lateral * (CONFIG.ROAD_WIDTH / 2 - 1);

        const item = randomItem();
        const boxGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
        const mat = new THREE.MeshToonMaterial({
            color: item.color,
            emissive: 0x222200,
        });
        const mesh = this._createToonMesh(boxGeo, mat);
        mesh.position.set(
            pos.x + normal.x * lateralPos,
            pos.y + 1.0,
            pos.z + normal.z * lateralPos
        );
        this.scene.add(mesh);

        this.droppedTraps.push({
            mesh,
            distance,
            lateralOffset: lateral,
            life: 15, // 道具保留15秒
            isItemDrop: true,
            itemData: item,
        });
    }

    dispose() {
        for (const box of this.boxes) {
            this.scene.remove(box.mesh);
        }
        for (const trap of this.droppedTraps) {
            this.scene.remove(trap.mesh);
        }
        for (const spill of this.oilSpills) {
            this.scene.remove(spill.mesh);
        }
        this.boxes = [];
        this.droppedTraps = [];
        this.oilSpills = [];
        this.lightningCooldown = 0;
    }
}
