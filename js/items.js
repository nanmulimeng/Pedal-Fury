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
    { id: 'spring', name: '弹簧', color: 0xff8800, emoji: '🔩', weight: 8 },
    { id: 'magnet', name: '磁铁', color: 0xff0044, emoji: '🧲', weight: 6 },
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

export class ItemSystem {
    constructor(scene, road) {
        this.scene = scene;
        this.road = road;
        this.boxes = [];
        this.droppedTraps = []; // 玩家/AI扔出的香蕉皮
        this._createItemBoxes();
    }

    // 辅助函数：创建带卡通描边的Mesh
    _createToonMesh(geometry, material) {
        const mesh = new THREE.Mesh(geometry, material);
        material.polygonOffset = true;
        material.polygonOffsetFactor = 1;
        material.polygonOffsetUnits = 1;
        const edgesGeo = new THREE.EdgesGeometry(geometry, 15);
        const edgesMat = new THREE.LineBasicMaterial({ color: 0x000000 });
        const edges = new THREE.LineSegments(edgesGeo, edgesMat);
        mesh.add(edges);
        return mesh;
    }

    _createItemBoxes() {
        const boxGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9); // 放大一点

        for (let i = 0; i < CONFIG.ITEM_BOX_COUNT; i++) {
            // 均匀分布在赛道上（避开起点和终点附近）
            const dist = 80 + (i / CONFIG.ITEM_BOX_COUNT) * (CONFIG.RACE_DISTANCE - 160);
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

        return { playerPickup: null, trapsHit: [] };
    }

    // 检查玩家是否拾取道具箱
    checkPickup(playerDistance, playerLateral) {
        for (const box of this.boxes) {
            if (!box.active) continue;
            const distAlong = Math.abs(box.distance - playerDistance);
            if (distAlong < 3) {
                const latDist = Math.abs(box.lateralOffset - playerLateral);
                if (latDist < 0.4) {
                    box.active = false;
                    box.respawnTimer = CONFIG.ITEM_RESPAWN_TIME;
                    return randomItem();
                }
            }
        }
        return null;
    }

    // 检查是否踩到掉落的陷阱
    checkTrapHit(distance, lateral) {
        for (let i = this.droppedTraps.length - 1; i >= 0; i--) {
            const trap = this.droppedTraps[i];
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

    dispose() {
        for (const box of this.boxes) {
            this.scene.remove(box.mesh);
        }
        for (const trap of this.droppedTraps) {
            this.scene.remove(trap.mesh);
        }
        this.boxes = [];
        this.droppedTraps = [];
    }
}
