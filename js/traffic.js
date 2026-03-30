// 交通障碍物系统
import * as THREE from 'three';
import { CONFIG } from './config.js';

export class TrafficSystem {
    constructor(scene, road) {
        this.scene = scene;
        this.road = road;
        this.vehicles = [];
        this._createVehicles();
    }

    _createVehicles() {
        const colors = [0x4444aa, 0xaa4444, 0x44aa44, 0xaaaa44, 0xeeeeee, 0x222222];

        // 辅助函数：创建带卡通描边的Mesh（克隆材质以避免污染）
        const createToonMesh = (geometry, material) => {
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
        };

        const windowMat = new THREE.MeshToonMaterial({ color: 0x88ccff, transparent: true, opacity: 0.8 });
        const darkMat = new THREE.MeshToonMaterial({ color: 0x111111 });

        for (let i = 0; i < CONFIG.TRAFFIC_COUNT; i++) {
            const isLarge = Math.random() > 0.6;
            const group = new THREE.Group();

            const carColor = colors[Math.floor(Math.random() * colors.length)];
            const bodyMat = new THREE.MeshToonMaterial({ color: carColor });

            if (isLarge) {
                // 卡车
                const bodyGeo = new THREE.BoxGeometry(1.8, 2.0, 4.5);
                const body = createToonMesh(bodyGeo, bodyMat);
                body.position.set(0, 1.3, -0.5); // 后移一点
                group.add(body);

                // 驾驶室
                const cabGeo = new THREE.BoxGeometry(1.8, 1.4, 1.5);
                const cab = createToonMesh(cabGeo, bodyMat);
                cab.position.set(0, 1.6, 2.5);
                group.add(cab);

                // 卡车挡风玻璃
                const winGeo = new THREE.BoxGeometry(1.6, 0.6, 0.1);
                const windshield = createToonMesh(winGeo, windowMat);
                windshield.position.set(0, 1.8, 3.26);
                group.add(windshield);

                // 车头格栅
                const grillGeo = new THREE.BoxGeometry(1.2, 0.6, 0.1);
                const grillMat = new THREE.MeshToonMaterial({ color: 0x333333 });
                const grill = createToonMesh(grillGeo, grillMat);
                grill.position.set(0, 1.2, 3.26);
                group.add(grill);

            } else {
                // 小车（更圆润）
                const bodyGeo = new THREE.BoxGeometry(1.6, 0.8, 3.2);
                const body = createToonMesh(bodyGeo, bodyMat);
                body.position.y = 0.7;
                group.add(body);

                // 车顶（梯形外观，通过调整顶点或用简单box）
                const roofGeo = new THREE.BoxGeometry(1.2, 0.6, 1.6);
                const roof = createToonMesh(roofGeo, bodyMat);
                roof.position.set(0, 1.4, -0.2);
                group.add(roof);

                // 挡风玻璃
                const winFrontGeo = new THREE.BoxGeometry(1.0, 0.4, 0.1);
                const winFront = createToonMesh(winFrontGeo, windowMat);
                winFront.position.set(0, 1.4, 0.6);
                winFront.rotation.x = -0.2;
                group.add(winFront);

                const winBackGeo = new THREE.BoxGeometry(1.0, 0.4, 0.1);
                const winBack = createToonMesh(winBackGeo, windowMat);
                winBack.position.set(0, 1.4, -1.0);
                winBack.rotation.x = 0.2;
                group.add(winBack);

                // 车灯
                const lightGeo = new THREE.CircleGeometry(0.15, 8);
                const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffaa });
                for (let j of [-1, 1]) {
                    const light = new THREE.Mesh(lightGeo, lightMat);
                    light.position.set(j * 0.5, 0.8, 1.61);
                    group.add(light);
                    
                    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
                    const tailLight = new THREE.Mesh(lightGeo, tailLightMat);
                    tailLight.position.set(j * 0.5, 0.8, -1.61);
                    tailLight.rotation.y = Math.PI;
                    group.add(tailLight);
                }
            }

            // 轮子（加厚加黑加描边）
            const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.2, 12);
            const wheelPositions = isLarge ?
                [[-0.9, 0.35, 2.5], [0.9, 0.35, 2.5], [-0.9, 0.35, -1.5], [0.9, 0.35, -1.5], [-0.9, 0.35, -0.5], [0.9, 0.35, -0.5]] :
                [[-0.8, 0.35, 1.0], [0.8, 0.35, 1.0], [-0.8, 0.35, -1.0], [0.8, 0.35, -1.0]];

            for (const [wx, wy, wz] of wheelPositions) {
                const wheel = createToonMesh(wheelGeo, darkMat);
                wheel.rotation.z = Math.PI / 2;
                wheel.position.set(wx, wy, wz);
                // 轮毂
                const capGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.22, 8);
                const capMat = new THREE.MeshToonMaterial({ color: 0xcccccc });
                const cap = createToonMesh(capGeo, capMat);
                wheel.add(cap);
                group.add(wheel);
            }

            this.scene.add(group);

            const vehicle = {
                group,
                distance: 50 + Math.random() * (CONFIG.RACE_DISTANCE - 100),
                lateralOffset: (Math.random() > 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.3),
                speed: 40 + Math.random() * 60, // km/h 慢速行驶
                isLarge,
                direction: Math.random() > 0.3 ? 1 : -1, // 大部分同向，少数对向
            };

            this.vehicles.push(vehicle);
        }
    }

    update(dt, playerDistance) {
        for (const v of this.vehicles) {
            // 移动
            const mps = (v.speed / 3.6) * v.direction;
            v.distance += mps * dt;

            // 循环：如果离玩家太远则重新生成
            if (v.distance < playerDistance - 100) {
                v.distance = playerDistance + 200 + Math.random() * 300;
                v.lateralOffset = (Math.random() > 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.4);
            }
            if (v.distance > playerDistance + 500) {
                v.distance = playerDistance + 50 + Math.random() * 200;
            }

            // 更新位置
            const pos = this.road.getPointAt(v.distance);
            const tangent = this.road.getTangentAt(v.distance);
            const normal = this.road.getNormalAt(v.distance);

            if (!pos || !tangent || !normal) continue;

            const lateralPos = v.lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1.5);
            v.group.position.set(
                pos.x + normal.x * lateralPos,
                pos.y,
                pos.z + normal.z * lateralPos
            );

            // 朝向
            const lookDir = v.direction > 0 ? 1 : -1;
            const lookTarget = new THREE.Vector3(
                pos.x + tangent.x * lookDir * 5 + normal.x * lateralPos,
                pos.y + tangent.y * lookDir * 5,
                pos.z + tangent.z * lookDir * 5 + normal.z * lateralPos
            );
            v.group.lookAt(lookTarget);
        }
    }

    checkCollision(playerDistance, playerLateral) {
        for (const v of this.vehicles) {
            const distAlong = Math.abs(v.distance - playerDistance);
            const size = v.isLarge ? 3.5 : 2.5;
            if (distAlong < size) {
                const latDist = Math.abs(v.lateralOffset - playerLateral);
                const latThreshold = v.isLarge ? 0.3 : 0.25;
                if (latDist < latThreshold) {
                    return true;
                }
            }
        }
        return false;
    }

    dispose() {
        for (const v of this.vehicles) {
            this.scene.remove(v.group);
        }
        this.vehicles = [];
    }
}
