// 路面特殊区域系统：加速带、跳台、水坑、滚石、血包、能量球
import * as THREE from 'three';
import { CONFIG } from './config.js';

export class HazardSystem {
    constructor(scene, road) {
        this.scene = scene;
        this.road = road;
        this.boostPads = [];
        this.ramps = [];
        this.puddles = [];
        this.rocks = [];
        this.healthPacks = [];
        this.energyOrbs = [];

        this._createBoostPads();
        this._createRamps();
        this._createPuddles();
        this._createRocks();
        this._createHealthPacks();
        this._createEnergyOrbs();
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

    // ===== 加速带 =====
    _createBoostPads() {
        const geo = new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH * 0.6, 3);
        const mat = new THREE.MeshToonMaterial({
            color: 0x0088ff,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide,
        });

        for (let i = 0; i < CONFIG.BOOST_PAD_COUNT; i++) {
            const dist = 60 + (i / CONFIG.BOOST_PAD_COUNT) * (CONFIG.RACE_DISTANCE - 120);
            const pos = this.road.getPointAt(dist);
            const tangent = this.road.getTangentAt(dist);
            if (!pos || !tangent) continue;

            const mesh = new THREE.Mesh(geo.clone(), mat.clone());
            mesh.position.set(pos.x, pos.y + 0.05, pos.z);
            mesh.rotation.x = -Math.PI / 2;
            // 对齐道路方向
            mesh.lookAt(pos.x + tangent.x, pos.y + 0.05, pos.z + tangent.z);
            mesh.rotateX(-Math.PI / 2);

            // 箭头装饰
            const arrowGeo = new THREE.ConeGeometry(0.5, 1.5, 3);
            const arrowMat = new THREE.MeshToonMaterial({ color: 0x00ffff });
            for (let j = -1; j <= 1; j++) {
                const arrow = this._createToonMesh(arrowGeo, arrowMat);
                const normal = this.road.getNormalAt(dist);
                arrow.position.set(
                    pos.x + normal.x * j * 1.5,
                    pos.y + 0.3,
                    pos.z + normal.z * j * 1.5
                );
                arrow.rotation.x = -Math.PI / 2;
                arrow.lookAt(pos.x + tangent.x + normal.x * j * 1.5, pos.y + 0.3, pos.z + tangent.z + normal.z * j * 1.5);
                arrow.rotateX(-Math.PI / 2);
                this.scene.add(arrow);
            }

            this.scene.add(mesh);
            this.boostPads.push({ mesh, distance: dist });
        }
    }

    // ===== 跳台 =====
    _createRamps() {
        for (let i = 0; i < CONFIG.RAMP_COUNT; i++) {
            const dist = 100 + (i / CONFIG.RAMP_COUNT) * (CONFIG.RACE_DISTANCE - 200);
            const pos = this.road.getPointAt(dist);
            const tangent = this.road.getTangentAt(dist);
            const normal = this.road.getNormalAt(dist);
            if (!pos || !tangent || !normal) continue;

            // 用BoxGeometry剪切成斜坡：后端贴地，前端抬高
            const rampW = CONFIG.ROAD_WIDTH * 0.5;
            const rampLen = 3.5;
            const rampH = 1.2;
            const geo = new THREE.BoxGeometry(rampW, rampH, rampLen, 1, 1, 1);
            const posAttr = geo.attributes.position;
            for (let v = 0; v < posAttr.count; v++) {
                const y = posAttr.getY(v);
                const z = posAttr.getZ(v);
                if (y > 0) {
                    // 后部(z<0)顶面压到底，前部(z>0)保持高度 → 形成斜坡
                    const t = (z / (rampLen / 2) + 1) / 2; // 0=后端 1=前端
                    posAttr.setY(v, y * t);
                }
            }
            posAttr.needsUpdate = true;
            geo.computeVertexNormals();

            const mat = new THREE.MeshToonMaterial({ color: 0xffaa00 });
            const mesh = this._createToonMesh(geo, mat);
            mesh.position.set(pos.x, pos.y, pos.z);

            // 对齐道路方向（+Z = 前进方向）
            const lookTarget = new THREE.Vector3(
                pos.x + tangent.x * 5,
                pos.y,
                pos.z + tangent.z * 5
            );
            mesh.lookAt(lookTarget);

            // 警示条纹（黄黑相间）
            const stripeGeo = new THREE.BoxGeometry(rampW + 0.1, 0.05, 0.3);
            const stripeMat = new THREE.MeshToonMaterial({ color: 0x222222 });
            for (let s = 0; s < 3; s++) {
                const stripe = new THREE.Mesh(stripeGeo, stripeMat);
                stripe.position.z = -rampLen / 2 + (s + 0.5) * (rampLen / 3);
                stripe.position.y = rampH * ((s + 0.5) / 3) * 0.5 + 0.03;
                mesh.add(stripe);
            }

            this.scene.add(mesh);
            this.ramps.push({ mesh, distance: dist });
        }
    }

    // ===== 水坑 =====
    _createPuddles() {
        const geo = new THREE.CylinderGeometry(1.8, 1.8, 0.1, 12);
        const mat = new THREE.MeshToonMaterial({
            color: 0x44aaff,
            transparent: true,
            opacity: 0.8,
        });
        const borderMat = new THREE.MeshToonMaterial({ color: 0x0055aa });

        for (let i = 0; i < CONFIG.PUDDLE_COUNT; i++) {
            const dist = 50 + Math.random() * (CONFIG.RACE_DISTANCE - 100);
            const lateralOffset = (Math.random() - 0.5) * 1.0;
            const pos = this.road.getPointAt(dist);
            const normal = this.road.getNormalAt(dist);
            if (!pos || !normal) continue;

            const lateralPos = lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);
            
            const group = new THREE.Group();
            const mesh = new THREE.Mesh(geo.clone(), mat.clone());
            mesh.position.y = 0.05;
            
            const borderGeo = new THREE.CylinderGeometry(1.9, 1.9, 0.08, 12);
            const border = new THREE.Mesh(borderGeo, borderMat);
            border.position.y = 0.04;
            
            group.add(border);
            group.add(mesh);
            
            group.position.set(
                pos.x + normal.x * lateralPos,
                pos.y,
                pos.z + normal.z * lateralPos
            );
            // 压扁成椭圆
            group.scale.set(1.2, 1, 0.8);
            group.rotation.y = Math.random() * Math.PI;

            this.scene.add(group);
            this.puddles.push({ mesh: group, distance: dist, lateralOffset });
        }
    }

    // ===== 滚石 =====
    _createRocks() {
        const geo = new THREE.DodecahedronGeometry(1.2, 1);
        const mat = new THREE.MeshToonMaterial({ color: 0x999999 });

        for (let i = 0; i < CONFIG.ROCK_COUNT; i++) {
            const startDist = 150 + (i / CONFIG.ROCK_COUNT) * (CONFIG.RACE_DISTANCE - 300);
            const mesh = this._createToonMesh(geo.clone(), mat.clone());
            // 稍微形变让它不那么完美圆
            const scaleX = 1;
            const scaleY = 0.9;
            const scaleZ = 1.1;
            mesh.scale.set(scaleX, scaleY, scaleZ);
            this.scene.add(mesh);

            // 计算实际碰撞半径（基于缩放后的几何体）
            const baseRadius = 1.2;
            const maxScale = Math.max(scaleX, scaleZ);
            const collisionRadius = baseRadius * maxScale;

            this.rocks.push({
                mesh,
                baseDist: startDist,
                distance: startDist,
                lateralOffset: -1.2, // 从路边开始
                lateralSpeed: 0.8 + Math.random() * 0.6, // 横穿速度
                lateralDir: 1,
                active: true,
                resetTimer: 0,
                collisionRadius, // 存储实际碰撞半径
                collisionWidth: collisionRadius * 0.6, // 横向碰撞宽度
            });
        }
    }

    // ===== 血包 =====
    _createHealthPacks() {
        for (let i = 0; i < CONFIG.HEALTH_PICKUP_COUNT; i++) {
            const dist = 40 + (i / CONFIG.HEALTH_PICKUP_COUNT) * (CONFIG.RACE_DISTANCE - 80);
            const lateralOffset = (Math.random() - 0.5) * 1.4;
            const pos = this.road.getPointAt(dist);
            const normal = this.road.getNormalAt(dist);
            if (!pos || !normal) continue;

            const lateralPos = lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);

            // 十字形血包（加粗带描边）
            const group = new THREE.Group();
            const mat = new THREE.MeshToonMaterial({ color: 0x00ff44 });
            
            const h = this._createToonMesh(new THREE.BoxGeometry(1.0, 0.35, 0.35), mat);
            const v = this._createToonMesh(new THREE.BoxGeometry(0.35, 0.35, 1.0), mat);
            group.add(h);
            group.add(v);
            
            // 外加一个半透明发光球壳
            const glowGeo = new THREE.SphereGeometry(0.8, 8, 8);
            const glowMat = new THREE.MeshBasicMaterial({ 
                color: 0x88ffaa, 
                transparent: true, 
                opacity: 0.3,
                side: THREE.BackSide
            });
            const glow = new THREE.Mesh(glowGeo, glowMat);
            group.add(glow);

            group.position.set(
                pos.x + normal.x * lateralPos,
                pos.y + 0.8,
                pos.z + normal.z * lateralPos
            );

            this.scene.add(group);
            this.healthPacks.push({
                mesh: group,
                distance: dist,
                lateralOffset,
                baseY: pos.y + 0.8,
                active: true,
                respawnTimer: 0,
            });
        }
    }

    // ===== 能量球 =====
    _createEnergyOrbs() {
        const geo = new THREE.DodecahedronGeometry(0.5, 0); // 用多面体显得更卡通
        const mat = new THREE.MeshToonMaterial({
            color: 0xffdd00,
            emissive: 0x554400,
        });

        for (let i = 0; i < CONFIG.ENERGY_ORB_COUNT; i++) {
            const dist = 30 + (i / CONFIG.ENERGY_ORB_COUNT) * (CONFIG.RACE_DISTANCE - 60);
            const lateralOffset = (Math.random() - 0.5) * 1.6;
            const pos = this.road.getPointAt(dist);
            const normal = this.road.getNormalAt(dist);
            if (!pos || !normal) continue;

            const lateralPos = lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);
            
            const group = new THREE.Group();
            const mesh = this._createToonMesh(geo.clone(), mat.clone());
            group.add(mesh);
            
            // 发光环
            const ringGeo = new THREE.TorusGeometry(0.7, 0.05, 4, 16);
            const ringMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = Math.PI / 2;
            group.add(ring);

            group.position.set(
                pos.x + normal.x * lateralPos,
                pos.y + 0.8,
                pos.z + normal.z * lateralPos
            );

            this.scene.add(group);
            this.energyOrbs.push({
                mesh: group,
                ring: ring,
                distance: dist,
                lateralOffset,
                baseY: pos.y + 0.8,
                active: true,
                respawnTimer: 0,
            });
        }
    }

    update(dt) {
        const time = Date.now() * 0.001;

        // 加速带动画（脉冲效果）
        for (const pad of this.boostPads) {
            pad.mesh.material.opacity = 0.5 + Math.sin(time * 4 + pad.distance) * 0.2;
        }

        // 滚石运动
        for (const rock of this.rocks) {
            if (!rock.active) {
                rock.resetTimer -= dt;
                if (rock.resetTimer <= 0) {
                    rock.active = true;
                    rock.lateralOffset = rock.lateralDir > 0 ? -1.2 : 1.2;
                    rock.lateralDir *= -1;
                }
                rock.mesh.visible = rock.active;
                continue;
            }

            // 横穿道路
            rock.lateralOffset += rock.lateralDir * rock.lateralSpeed * dt;
            if (Math.abs(rock.lateralOffset) > 1.3) {
                rock.lateralOffset = rock.lateralDir > 0 ? -1.2 : 1.2;
            }

            // 滚动动画
            rock.mesh.rotation.x += dt * 3;
            rock.mesh.rotation.z += dt * 2;

            // 更新位置
            const pos = this.road.getPointAt(rock.distance);
            const normal = this.road.getNormalAt(rock.distance);
            if (pos && normal) {
                const lateralPos = rock.lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);
                rock.mesh.position.set(
                    pos.x + normal.x * lateralPos,
                    pos.y + 0.8,
                    pos.z + normal.z * lateralPos
                );
            }
        }

        // 血包浮动旋转
        for (const hp of this.healthPacks) {
            if (hp.active) {
                hp.mesh.rotation.y += dt * 2;
                hp.mesh.position.y = hp.baseY + Math.sin(time * 3 + hp.distance) * 0.3;
                hp.mesh.visible = true;
            } else {
                hp.mesh.visible = false;
                hp.respawnTimer -= dt;
                if (hp.respawnTimer <= 0) hp.active = true;
            }
        }

        // 能量球浮动
        for (const orb of this.energyOrbs) {
            if (orb.active) {
                orb.mesh.rotation.y += dt * 3;
                orb.mesh.position.y = orb.baseY + Math.sin(time * 4 + orb.distance * 0.5) * 0.3;
                orb.mesh.visible = true;
            } else {
                orb.mesh.visible = false;
                orb.respawnTimer -= dt;
                if (orb.respawnTimer <= 0) orb.active = true;
            }
        }
    }

    // ===== 碰撞检测 =====

    checkBoostPad(distance) {
        for (const pad of this.boostPads) {
            if (Math.abs(pad.distance - distance) < 4) return true;
        }
        return false;
    }

    checkRamp(distance) {
        for (const ramp of this.ramps) {
            if (Math.abs(ramp.distance - distance) < 2.5) return true;
        }
        return false;
    }

    checkPuddle(distance, lateral) {
        for (const puddle of this.puddles) {
            if (Math.abs(puddle.distance - distance) < 3) {
                if (Math.abs(puddle.lateralOffset - lateral) < 0.5) return true;
            }
        }
        return false;
    }

    checkRock(distance, lateral) {
        for (const rock of this.rocks) {
            if (!rock.active) continue;
            // 使用实际碰撞半径而非固定阈值
            if (Math.abs(rock.distance - distance) < rock.collisionRadius) {
                if (Math.abs(rock.lateralOffset - lateral) < rock.collisionWidth) {
                    rock.active = false;
                    rock.resetTimer = 8;
                    return true;
                }
            }
        }
        return false;
    }

    checkHealthPack(distance, lateral) {
        for (const hp of this.healthPacks) {
            if (!hp.active) continue;
            if (Math.abs(hp.distance - distance) < 2) {
                if (Math.abs(hp.lateralOffset - lateral) < 0.4) {
                    hp.active = false;
                    hp.respawnTimer = 20;
                    return true;
                }
            }
        }
        return false;
    }

    checkEnergyOrb(distance, lateral) {
        for (const orb of this.energyOrbs) {
            if (!orb.active) continue;
            if (Math.abs(orb.distance - distance) < 2) {
                if (Math.abs(orb.lateralOffset - lateral) < 0.4) {
                    orb.active = false;
                    orb.respawnTimer = 15;
                    return true;
                }
            }
        }
        return false;
    }

    dispose() {
        // 清理所有3D对象
        for (const pad of this.boostPads) {
            if (pad.mesh) this.scene.remove(pad.mesh);
        }
        for (const ramp of this.ramps) {
            if (ramp.mesh) this.scene.remove(ramp.mesh);
        }
        for (const puddle of this.puddles) {
            if (puddle.mesh) this.scene.remove(puddle.mesh);
        }
        for (const rock of this.rocks) {
            if (rock.mesh) this.scene.remove(rock.mesh);
        }
        for (const hp of this.healthPacks) {
            if (hp.mesh) this.scene.remove(hp.mesh);
        }
        for (const orb of this.energyOrbs) {
            if (orb.mesh) this.scene.remove(orb.mesh);
        }
        // 清空数组
        this.boostPads = [];
        this.ramps = [];
        this.puddles = [];
        this.rocks = [];
        this.healthPacks = [];
        this.energyOrbs = [];
    }
}
