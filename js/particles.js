// 粒子特效系统
import * as THREE from 'three';

const POOL_SIZE = 500;
const pool = [];
const active = [];

export class ParticleSystem {
    constructor(scene) {
        this.scene = scene;
        this._mats = new Map();
        this._geoBase = new THREE.SphereGeometry(1, 4, 4);
        this._poolIndex = 0; // 环形索引，避免每次从头搜索

        for (let i = 0; i < POOL_SIZE; i++) {
            const mesh = new THREE.Mesh(this._geoBase, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
            mesh.visible = false;
            scene.add(mesh);
            pool.push({ mesh, inUse: false, velocity: new THREE.Vector3(), gravity: 0, life: 0, maxLife: 0 });
        }
    }

    _getMat(color) {
        if (!this._mats.has(color)) {
            this._mats.set(color, new THREE.MeshBasicMaterial({ color, transparent: true }));
        }
        return this._mats.get(color);
    }

    _spawn(opts) {
        // 环形搜索：上次找到的位置+1开始，O(1)最坏O(n)但均值接近1
        const start = this._poolIndex;
        let p = null;
        for (let i = 0; i < POOL_SIZE; i++) {
            const idx = (start + i) % POOL_SIZE;
            if (!pool[idx].inUse) {
                p = pool[idx];
                this._poolIndex = (idx + 1) % POOL_SIZE;
                break;
            }
        }
        if (!p) return;
        p.inUse = true;
        p.mesh.visible = true;
        p.mesh.position.copy(opts.position);
        p.mesh.material = this._getMat(opts.color);
        p.mesh.scale.setScalar(opts.size);
        p.velocity.copy(opts.velocity);
        p.life = opts.life;
        p.maxLife = opts.life;
        p.gravity = opts.gravity || 0;
        active.push(p);
    }

    _release(p) {
        p.inUse = false;
        p.mesh.visible = false;
        const idx = active.indexOf(p);
        if (idx !== -1) active.splice(idx, 1);
    }

    update(dt) {
        for (let i = active.length - 1; i >= 0; i--) {
            const p = active[i];
            p.life -= dt;
            if (p.life <= 0) { this._release(p); continue; }
            p.velocity.y += p.gravity * dt;
            p.mesh.position.addScaledVector(p.velocity, dt);
            const alpha = p.life / p.maxLife;
            p.mesh.material.opacity = alpha;
            p.mesh.scale.setScalar(alpha * 0.5 + 0.5);
        }
    }

    emitDust(position, speed) {
        if (speed < 15 || Math.random() > 0.3) return;
        const count = Math.floor(speed / 20);
        for (let i = 0; i < count; i++) {
            this._spawn({
                position: position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.5)),
                velocity: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2),
                color: 0xccbb99,
                size: 0.1 + Math.random() * 0.15,
                life: 0.5 + Math.random() * 0.5,
                gravity: -1,
            });
        }
    }

    emitSparks(position) {
        for (let i = 0; i < 12; i++) {
            this._spawn({
                position: position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3)),
                velocity: new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8),
                color: Math.random() > 0.5 ? 0xffaa00 : 0xff4400,
                size: 0.08 + Math.random() * 0.1,
                life: 0.3 + Math.random() * 0.3,
                gravity: -8,
            });
        }
    }

    emitBoostTrail(position, tangent) {
        for (let i = 0; i < 3; i++) {
            this._spawn({
                position: position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4)),
                velocity: new THREE.Vector3(-tangent.x * 3 + (Math.random() - 0.5) * 2, Math.random() * 1, -tangent.z * 3 + (Math.random() - 0.5) * 2),
                color: Math.random() > 0.3 ? 0x00ccff : 0x0088ff,
                size: 0.15 + Math.random() * 0.15,
                life: 0.4 + Math.random() * 0.3,
                gravity: -2,
            });
        }
    }

    emitCrashDebris(position) {
        for (let i = 0; i < 20; i++) {
            this._spawn({
                position: position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5)),
                velocity: new THREE.Vector3((Math.random() - 0.5) * 10, 2 + Math.random() * 6, (Math.random() - 0.5) * 10),
                color: [0xff4444, 0xffaa00, 0xffff00, 0x888888][Math.floor(Math.random() * 4)],
                size: 0.05 + Math.random() * 0.15,
                life: 0.6 + Math.random() * 0.6,
                gravity: -12,
            });
        }
    }

    emitPickup(position) {
        for (let i = 0; i < 15; i++) {
            const angle = (i / 15) * Math.PI * 2;
            this._spawn({
                position: position.clone().add(new THREE.Vector3(0, 1, 0)),
                velocity: new THREE.Vector3(Math.cos(angle) * 4, 2 + Math.random() * 3, Math.sin(angle) * 4),
                color: 0xffdd00,
                size: 0.12,
                life: 0.5,
                gravity: -5,
            });
        }
    }

    emitFireworks(position) {
        const colors = [0xff4444, 0x44ff44, 0x4444ff, 0xffff44, 0xff44ff, 0x44ffff, 0xff8800];
        for (let burst = 0; burst < 3; burst++) {
            const bColor = colors[Math.floor(Math.random() * colors.length)];
            const center = position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6));
            for (let i = 0; i < 25; i++) {
                const angle1 = Math.random() * Math.PI * 2;
                const angle2 = Math.random() * Math.PI;
                const speed = 4 + Math.random() * 6;
                this._spawn({
                    position: center.clone(),
                    velocity: new THREE.Vector3(Math.sin(angle2) * Math.cos(angle1) * speed, Math.cos(angle2) * speed, Math.sin(angle2) * Math.sin(angle1) * speed),
                    color: bColor,
                    size: 0.1 + Math.random() * 0.1,
                    life: 0.8 + Math.random() * 0.6,
                    gravity: -4,
                });
            }
        }
    }

    // 冲击波效果（弹簧道具使用）
    emitShockwave(position, color = 0xff8800) {
        // 环形扩散粒子
        for (let ring = 0; ring < 3; ring++) {
            const radius = 0.5 + ring * 0.5;
            const particleCount = 20 + ring * 10;
            for (let i = 0; i < particleCount; i++) {
                const angle = (i / particleCount) * Math.PI * 2;
                const x = Math.cos(angle) * radius;
                const z = Math.sin(angle) * radius;
                this._spawn({
                    position: position.clone().add(new THREE.Vector3(x, 0.2 + ring * 0.3, z)),
                    velocity: new THREE.Vector3(x * 3, Math.random() * 2, z * 3),
                    color: color,
                    size: 0.15 + Math.random() * 0.1,
                    life: 0.4 + Math.random() * 0.3,
                    gravity: -2,
                });
            }
        }
        // 中心爆发粒子
        for (let i = 0; i < 30; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 5 + Math.random() * 5;
            this._spawn({
                position: position.clone().add(new THREE.Vector3(0, 0.5, 0)),
                velocity: new THREE.Vector3(Math.cos(angle) * speed, 3 + Math.random() * 4, Math.sin(angle) * speed),
                color: 0xffffaa,
                size: 0.1 + Math.random() * 0.15,
                life: 0.3 + Math.random() * 0.3,
                gravity: -8,
            });
        }
    }

    // 单点火花效果
    emitSpark(position, color = 0xffaa00) {
        for (let i = 0; i < 8; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 3 + Math.random() * 4;
            this._spawn({
                position: position.clone().add(new THREE.Vector3(0, 0.8, 0)),
                velocity: new THREE.Vector3(Math.cos(angle) * speed, 2 + Math.random() * 3, Math.sin(angle) * speed),
                color: color,
                size: 0.08 + Math.random() * 0.08,
                life: 0.2 + Math.random() * 0.2,
                gravity: -6,
            });
        }
    }

    dispose() {
        for (const p of pool) this.scene.remove(p.mesh);
        pool.length = 0;
        active.length = 0;
        this._geoBase.dispose();
        for (const m of this._mats.values()) m.dispose();
        this._mats.clear();
    }
}
