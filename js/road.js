// 道路生成系统
import * as THREE from 'three';
import { CONFIG } from './config.js';

// 共享材质缓存（按颜色key）
const _sharedMats = new Map();
const _sharedToonMats = new Map();

function getSharedMat(color) {
    if (!_sharedMats.has(color)) _sharedMats.set(color, new THREE.MeshBasicMaterial({ color }));
    return _sharedMats.get(color);
}

function getSharedToonMat(color) {
    if (!_sharedToonMats.has(color)) _sharedToonMats.set(color, new THREE.MeshToonMaterial({ color }));
    return _sharedToonMats.get(color);
}

// 共享几何体
const _geoCache = new Map();
function getCachedGeo(key, factory) {
    if (!_geoCache.has(key)) _geoCache.set(key, factory());
    return _geoCache.get(key);
}

// 赛道分区定义
const ZONES = [
    { name: '城市', start: 0, end: 0.25, ground: 0x6b8e6b, fog: 0x9cb8c8, trees: 'city' },
    { name: '公园', start: 0.25, end: 0.50, ground: 0x4ade80, fog: 0x87CEEB, trees: 'park' },
    { name: '山岭', start: 0.50, end: 0.75, ground: 0x8b9d6b, fog: 0xa8b8a0, trees: 'mountain' },
    { name: '海岸', start: 0.75, end: 1.00, ground: 0xc2b280, fog: 0x7ec8e3, trees: 'coast' },
];

export class Road {
    constructor(scene) {
        this.scene = scene;
        this.roadCurve = null;
        this.roadLength = CONFIG.ROAD_LENGTH;
        this.envObjects = [];
        this.minimapPoints = null;
        this._generate();
    }

    // 清理共享缓存（在创建新道路前调用）
    static clearSharedCache() {
        for (const m of _sharedMats.values()) m.dispose();
        _sharedMats.clear();
        for (const m of _sharedToonMats.values()) m.dispose();
        _sharedToonMats.clear();
        for (const g of _geoCache.values()) g.dispose();
        _geoCache.clear();
    }

    _generate() {
        this._createCurve();
        this._buildMinimapData();
        this._createRoadMesh();
        this._createGround();
        this._createSky();
        this._createZoneDecorations();
        this._createGuardrails();
        this._createLamps();
        this._createDistanceMarkers();
        this._createStartFinishLine();
        this._createFinishArch();
        this._createClouds();
    }

    _createCurve() {
        const points = [];
        const segments = CONFIG.ROAD_SEGMENTS;
        let x = 0, z = 0, angle = 0;

        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            // 多层正弦叠加产生自然弯道
            const curvature =
                Math.sin(t * Math.PI * 3) * 0.015 +
                Math.sin(t * Math.PI * 7) * 0.008 +
                Math.sin(t * Math.PI * 13) * 0.004;
            angle += curvature;

            const segLen = this.roadLength / segments;
            x += Math.sin(angle) * segLen;
            z += Math.cos(angle) * segLen;

            // 起伏地形（柔和起伏，避免路面沉入地面）
            const y = Math.sin(t * Math.PI * 5) * 0.8 +
                       Math.sin(t * Math.PI * 11) * 0.4;

            points.push(new THREE.Vector3(x, y, z));
        }

        this.roadCurve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
        this.curveLength = this.roadCurve.getLength();
    }

    _buildMinimapData() {
        const count = 150;
        const pts = [];
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const p = this.roadCurve.getPointAt(t);
            pts.push({ x: p.x, z: p.z, t });
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.z < minZ) minZ = p.z;
            if (p.z > maxZ) maxZ = p.z;
        }
        this.minimapPoints = pts;
        this.minimapBounds = { minX, maxX, minZ, maxZ };
    }

    getMinimapData() {
        return { points: this.minimapPoints, bounds: this.minimapBounds };
    }

    getZoneAt(distance) {
        const t = distance / this.curveLength;
        for (const zone of ZONES) {
            if (t >= zone.start && t < zone.end) return zone;
        }
        return ZONES[ZONES.length - 1];
    }

    _createRoadMesh() {
        const steps = 1000;
        const halfW = CONFIG.ROAD_WIDTH / 2;
        const shoulderW = CONFIG.SHOULDER_WIDTH;

        // 主路面
        const roadGeo = this._buildRoadStrip(steps, halfW, 0x333333);
        // 路肩
        this._buildRoadStrip(steps, halfW + shoulderW, 0x555544, halfW);
        // 道路中心线和车道线
        this._buildLaneMarkings(steps, halfW);
    }

    _buildRoadStrip(steps, halfWidth, color, innerHalf = 0) {
        const positions = [];
        const indices = [];
        const uvs = [];

        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);

            // 法线方向（水平垂直于切线）
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

            if (innerHalf > 0) {
                // 路肩：左外侧
                positions.push(
                    point.x + normal.x * halfWidth, point.y - 0.02, point.z + normal.z * halfWidth,
                    point.x + normal.x * innerHalf, point.y - 0.02, point.z + normal.z * innerHalf
                );
                // 路肩：右外侧
                const idx = (i) * 2;
                if (i > 0) {
                    const p = (i - 1) * 2;
                    indices.push(p, p + 1, idx, idx, p + 1, idx + 1);
                }
                uvs.push(0, t * 50, 1, t * 50);
            } else {
                positions.push(
                    point.x - normal.x * halfWidth, point.y, point.z - normal.z * halfWidth,
                    point.x + normal.x * halfWidth, point.y, point.z + normal.z * halfWidth
                );
                const idx = i * 2;
                if (i > 0) {
                    const p = (i - 1) * 2;
                    indices.push(p, idx, p + 1, idx, idx + 1, p + 1);
                }
                uvs.push(0, t * 100, 1, t * 100);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();

        const mat = new THREE.MeshToonMaterial({
            color: color,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);

        // 右侧路肩
        if (innerHalf > 0) {
            this._buildRoadStripRight(steps, halfWidth, innerHalf, color);
        }

        return mesh;
    }

    _buildRoadStripRight(steps, halfWidth, innerHalf, color) {
        const positions = [];
        const indices = [];

        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

            positions.push(
                point.x - normal.x * innerHalf, point.y - 0.02, point.z - normal.z * innerHalf,
                point.x - normal.x * halfWidth, point.y - 0.02, point.z - normal.z * halfWidth
            );
            const idx = i * 2;
            if (i > 0) {
                const p = (i - 1) * 2;
                indices.push(p, idx, p + 1, idx, idx + 1, p + 1);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mat = new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide });
        this.scene.add(new THREE.Mesh(geo, mat));
    }

    _buildLaneMarkings(steps, halfW) {
        // 中心黄线
        this._buildMarkingLine(steps, 0, 0.15, 0xddaa00, true);
        // 车道白线
        const laneW = CONFIG.ROAD_WIDTH / 4;
        this._buildMarkingLine(steps, -laneW, 0.1, 0xffffff, false);
        this._buildMarkingLine(steps, laneW, 0.1, 0xffffff, false);
    }

    _buildMarkingLine(steps, offset, width, color, solid) {
        const positions = [];
        const indices = [];
        let prevInDash = false;

        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            // 虚线逻辑
            let inDash = true;
            if (!solid) {
                const dashLen = 0.005;
                const cycle = t % (dashLen * 2);
                inDash = cycle <= dashLen;
                if (!inDash) {
                    prevInDash = false;
                    continue;
                }
            }

            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

            const cx = point.x + normal.x * offset;
            const cz = point.z + normal.z * offset;

            const idx = positions.length / 3;
            positions.push(
                cx - normal.x * width, point.y + 0.02, cz - normal.z * width,
                cx + normal.x * width, point.y + 0.02, cz + normal.z * width
            );
            // 只在同一段虚线内连接三角形（prevInDash确保不跨越间隙）
            if (idx >= 2 && prevInDash) {
                indices.push(idx - 2, idx, idx - 1, idx, idx + 1, idx - 1);
            }
            prevInDash = inDash;
        }

        if (positions.length < 12) return;

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
        this.scene.add(new THREE.Mesh(geo, mat));
    }

    _createGround() {
        const groundMat = getSharedToonMat(0x4ade80);
        const groundGeo = getCachedGeo('ground', () => new THREE.PlaneGeometry(2000, 2000));
        this.ground = new THREE.Mesh(groundGeo, groundMat);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.position.y = -2.0;
        this.scene.add(this.ground);
    }

    _createSky() {
        // 卡通风格的光照
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
        this.scene.add(ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xfff5b6, 1.2); // 暖色阳光
        this.dirLight.position.set(100, 200, 50);
        this.dirLight.castShadow = true;
        // 调整阴影相机范围覆盖道路
        this.dirLight.shadow.camera.top = 50;
        this.dirLight.shadow.camera.bottom = -50;
        this.dirLight.shadow.camera.left = -50;
        this.dirLight.shadow.camera.right = 50;
        this.dirLight.shadow.mapSize.width = 2048;
        this.dirLight.shadow.mapSize.height = 2048;
        this.scene.add(this.dirLight);
        this.scene.add(this.dirLight.target);

        // 卡通风格雾效（明亮的蓝天色）
        this.scene.fog = new THREE.Fog(0x87CEEB, 80, 400);
    }

    // 辅助函数：创建带卡通描边的Mesh（克隆材质以避免污染共享材质）
    _createToonMesh(geometry, material) {
        // 克隆材质以避免修改共享材质
        const clonedMat = material.clone();
        clonedMat.polygonOffset = true;
        clonedMat.polygonOffsetFactor = 1;
        clonedMat.polygonOffsetUnits = 1;
        const mesh = new THREE.Mesh(geometry, clonedMat);
        const edgesGeo = new THREE.EdgesGeometry(geometry, 15);
        const edgesMat = getSharedMat(0x000000); // 共享黑色描边
        const edges = new THREE.LineSegments(edgesGeo, edgesMat);
        mesh.add(edges);
        return mesh;
    }

    // 使用共享材质的toonMesh变体
    _createToon(color) {
        const mat = getSharedToonMat(color);
        return mat;
    }

    _createZoneDecorations() {
        const trunkGeo = getCachedGeo('trunk', () => new THREE.CylinderGeometry(0.2, 0.3, 2, 6));
        const trunkMat = getSharedToonMat(0x8b5a2b);
        const palmTrunkMat = getSharedToonMat(0x9e7e4e);

        // 不同形态的树冠
        const roundLeaf = getCachedGeo('roundLeaf', () => new THREE.DodecahedronGeometry(1.5, 1));
        const coneLeaf = getCachedGeo('coneLeaf', () => new THREE.ConeGeometry(1.2, 2.5, 6));
        const palmLeaf = getCachedGeo('palmLeaf', () => new THREE.DodecahedronGeometry(1.8, 0));

        const leafColors = {
            park: [0x32cd32, 0x3cb371, 0x228b22],
            mountain: [0x2e5a2e, 0x3a6b3a, 0x4a7a3a],
            coast: [0x2d8b2d, 0x38a838],
            city: [0x3a7a3a, 0x4a8a4a],
        };

        // 城市特有：建筑物剪影
        const buildingGeo1 = getCachedGeo('bld1', () => new THREE.BoxGeometry(3, 8, 3));
        const buildingGeo2 = getCachedGeo('bld2', () => new THREE.BoxGeometry(4, 12, 4));
        const buildingGeo3 = getCachedGeo('bld3', () => new THREE.BoxGeometry(2.5, 6, 5));
        const buildingMats = [
            getSharedToonMat(0x778899),
            getSharedToonMat(0x696969),
            getSharedToonMat(0x808080),
            getSharedToonMat(0x5f6b7a),
        ];

        // 山岭特有：岩石
        const rockGeo = getCachedGeo('rock', () => new THREE.DodecahedronGeometry(1, 0));
        const rockMat = getSharedToonMat(0x888888);

        const totalCount = CONFIG.TREE_COUNT;
        for (let i = 0; i < totalCount; i++) {
            const t = Math.random();
            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
            const side = Math.random() > 0.5 ? 1 : -1;

            // 判断所在区域
            const zone = ZONES.find(z => t >= z.start && t < z.end) || ZONES[0];
            const zoneType = zone.trees;
            const baseDist = CONFIG.ROAD_WIDTH / 2 + CONFIG.SHOULDER_WIDTH + 2;

            if (zoneType === 'city') {
                // 城市：建筑物 + 少量树
                const dist = baseDist + 3 + Math.random() * 15;
                const px = point.x + normal.x * side * dist;
                const pz = point.z + normal.z * side * dist;
                if (Math.random() < 0.6) {
                    const geos = [buildingGeo1, buildingGeo2, buildingGeo3];
                    const geo = geos[Math.floor(Math.random() * geos.length)];
                    const mat = buildingMats[Math.floor(Math.random() * buildingMats.length)];
                    const bld = this._createToonMesh(geo, mat);
                    const h = geo.parameters.height;
                    bld.position.set(px, point.y + h / 2, pz);
                    bld.rotation.y = Math.random() * Math.PI;
                    // 窗户装饰
                    const winMat = getSharedMat(0xffffaa);
                    for(let wy = -h/2 + 2; wy < h/2 - 1; wy += 2) {
                        for(let wx = -1; wx <= 1; wx += 2) {
                            if(Math.random() > 0.5) {
                                const winGeo = getCachedGeo('win', () => new THREE.PlaneGeometry(0.8, 1));
                                const win = new THREE.Mesh(winGeo, winMat);
                                win.position.set(wx, wy, geo.parameters.depth/2 + 0.06);
                                bld.add(win);
                            }
                        }
                    }
                    this.scene.add(bld);
                } else {
                    this._addTree(point, normal, side, dist, trunkGeo, trunkMat, roundLeaf, leafColors.city);
                }
            } else if (zoneType === 'park') {
                // 公园：密集多彩树木 + 花坛
                const dist = baseDist + 1 + Math.random() * 18;
                this._addTree(point, normal, side, dist, trunkGeo, trunkMat,
                    Math.random() > 0.3 ? roundLeaf : coneLeaf, leafColors.park);
                // 偶尔加灌木
                if (Math.random() < 0.3) {
                    const bushGeo = getCachedGeo('bush', () => new THREE.SphereGeometry(0.6, 6, 4));
                    const bushMat = getSharedToonMat(leafColors.park[Math.floor(Math.random() * leafColors.park.length)]);
                    const bush = this._createToonMesh(bushGeo, bushMat);
                    const d2 = baseDist + Math.random() * 3;
                    bush.position.set(
                        point.x + normal.x * side * d2,
                        point.y + 0.3,
                        point.z + normal.z * side * d2
                    );
                    this.scene.add(bush);
                }
            } else if (zoneType === 'mountain') {
                // 山岭：松树 + 岩石
                const dist = baseDist + 1 + Math.random() * 15;
                if (Math.random() < 0.5) {
                    this._addTree(point, normal, side, dist, trunkGeo, trunkMat, coneLeaf, leafColors.mountain);
                } else {
                    const rock = this._createToonMesh(rockGeo, rockMat);
                    const scale = 0.5 + Math.random() * 2;
                    rock.position.set(
                        point.x + normal.x * side * dist,
                        point.y + scale * 0.4,
                        point.z + normal.z * side * dist
                    );
                    rock.scale.set(scale, scale * 0.6, scale);
                    rock.rotation.set(Math.random(), Math.random(), Math.random());
                    this.scene.add(rock);
                }
            } else if (zoneType === 'coast') {
                // 海岸：棕榈树 + 稀疏
                const dist = baseDist + 2 + Math.random() * 20;
                if (Math.random() < 0.6) {
                    this._addTree(point, normal, side, dist, trunkGeo, palmTrunkMat, palmLeaf, leafColors.coast, true);
                }
            }
        }
    }

    _addTree(point, normal, side, dist, trunkGeo, trunkMat, leafGeo, colors, isPalm = false) {
        const tx = point.x + normal.x * side * dist;
        const tz = point.z + normal.z * side * dist;
        const ty = point.y;
        const scale = isPalm ? (1.0 + Math.random() * 0.8) : (0.7 + Math.random() * 1.0);

        const trunk = this._createToonMesh(trunkGeo, trunkMat);
        const trunkH = isPalm ? scale * 2 : scale;
        trunk.position.set(tx, ty + trunkH, tz);
        trunk.scale.set(scale * 0.6, isPalm ? scale * 2 : scale, scale * 0.6);
        if (isPalm) trunk.rotation.z = (Math.random() - 0.5) * 0.3;
        this.scene.add(trunk);

        const leafColor = colors[Math.floor(Math.random() * colors.length)];
        const leafMat = getSharedToonMat(leafColor);
        const leaf = this._createToonMesh(leafGeo, leafMat);
        leaf.position.set(tx, ty + (isPalm ? scale * 4 : scale * 2.5), tz);
        leaf.scale.setScalar(scale);
        this.scene.add(leaf);
    }

    _createGuardrails() {
        const railGeo = getCachedGeo('rail', () => new THREE.BoxGeometry(0.1, 0.5, 3));
        const postGeo = getCachedGeo('post', () => new THREE.CylinderGeometry(0.05, 0.05, 0.8, 4));
        const railMat = getSharedToonMat(0xcccccc);
        const postMat = getSharedToonMat(0x888888);
        const railDist = CONFIG.ROAD_WIDTH / 2 + CONFIG.SHOULDER_WIDTH + 0.3;

        for (let i = 0; i < 300; i++) {
            const t = i / 300;
            const zone = ZONES.find(z => t >= z.start && t < z.end) || ZONES[0];
            if (zone.trees !== 'mountain' && zone.trees !== 'coast') continue;

            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

            for (const side of [-1, 1]) {
                const px = point.x + normal.x * side * railDist;
                const pz = point.z + normal.z * side * railDist;
                const rail = new THREE.Mesh(railGeo, railMat);
                rail.position.set(px, point.y + 0.5, pz);
                rail.lookAt(px + tangent.x, point.y + 0.5, pz + tangent.z);
                this.scene.add(rail);
                const post = new THREE.Mesh(postGeo, postMat);
                post.position.set(px, point.y + 0.4, pz);
                this.scene.add(post);
            }
        }
    }

    _createLamps() {
        const poleGeo = getCachedGeo('pole', () => new THREE.CylinderGeometry(0.05, 0.07, 4, 6));
        const poleMat = getSharedToonMat(0x444444);
        const lightGeo = getCachedGeo('light', () => new THREE.SphereGeometry(0.2, 6, 4));
        const lightMat = getSharedMat(0xffffaa);
        const lampDist = CONFIG.ROAD_WIDTH / 2 + CONFIG.SHOULDER_WIDTH + 0.5;

        for (let i = 0; i < 80; i++) {
            const t = i / 80;
            const zone = ZONES.find(z => t >= z.start && t < z.end) || ZONES[0];
            // 城市区才有路灯
            if (zone.trees !== 'city') continue;

            const point = this.roadCurve.getPointAt(t);
            const normal = this.getNormalAt(t * this.curveLength);
            const side = (i % 2 === 0) ? 1 : -1;

            const px = point.x + normal.x * side * lampDist;
            const pz = point.z + normal.z * side * lampDist;

            const pole = new THREE.Mesh(poleGeo, poleMat);
            pole.position.set(px, point.y + 2, pz);
            this.scene.add(pole);

            const light = new THREE.Mesh(lightGeo, lightMat);
            light.position.set(px, point.y + 4.2, pz);
            this.scene.add(light);
        }
    }

    _createDistanceMarkers() {
        const markerGeo = new THREE.BoxGeometry(0.3, 1.2, 0.1);
        const markerDist = CONFIG.ROAD_WIDTH / 2 + CONFIG.SHOULDER_WIDTH + 1;

        for (let d = 200; d < CONFIG.RACE_DISTANCE; d += 200) {
            const t = d / this.curveLength;
            if (t >= 1) break;
            const point = this.roadCurve.getPointAt(t);
            const tangent = this.roadCurve.getTangentAt(t);
            const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

            // 右侧里程牌
            const canvas = document.createElement('canvas');
            canvas.width = 64;
            canvas.height = 128;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#225522';
            ctx.fillRect(0, 0, 64, 128);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 32px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${d}m`, 32, 75);

            const tex = new THREE.CanvasTexture(canvas);
            const mat = new THREE.MeshBasicMaterial({ map: tex });
            const marker = new THREE.Mesh(markerGeo, mat);
            marker.position.set(
                point.x + normal.x * markerDist,
                point.y + 0.6,
                point.z + normal.z * markerDist
            );
            const lookTarget = new THREE.Vector3(
                point.x, point.y + 0.6, point.z
            );
            marker.lookAt(lookTarget);
            this.scene.add(marker);
        }
    }

    _createStartFinishLine() {
        // 起点线
        const startPoint = this.roadCurve.getPointAt(0.001);
        const startTangent = this.roadCurve.getTangentAt(0.001);
        const startNormal = new THREE.Vector3(-startTangent.z, 0, startTangent.x).normalize();

        const lineGeo = new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, 2);
        // 卡通终点线/起点线图案
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        const sq = 32;
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 8; col++) {
                ctx.fillStyle = (row + col) % 2 === 0 ? '#fff' : '#000';
                ctx.fillRect(col * sq, row * sq, sq, sq);
            }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 1);
        tex.magFilter = THREE.NearestFilter; // 保持像素感

        const lineMat = new THREE.MeshToonMaterial({
            map: tex,
            side: THREE.DoubleSide
        });
        const startLine = new THREE.Mesh(lineGeo, lineMat);
        startLine.position.copy(startPoint);
        startLine.position.y += 0.02;
        startLine.rotation.x = -Math.PI / 2;
        startLine.rotation.z = Math.atan2(startTangent.x, startTangent.z);
        this.scene.add(startLine);

        // 终点线
        const finishT = CONFIG.RACE_DISTANCE / this.curveLength;
        if (finishT < 1) {
            const endPoint = this.roadCurve.getPointAt(finishT);
            const endTangent = this.roadCurve.getTangentAt(finishT);

            // 棋盘格终点线
            const finishMat = new THREE.MeshToonMaterial({
                map: tex,
                side: THREE.DoubleSide
            });
            const finishLine = new THREE.Mesh(lineGeo, finishMat);
            finishLine.position.copy(endPoint);
            finishLine.position.y += 0.05;
            finishLine.rotation.x = -Math.PI / 2;
            finishLine.rotation.z = Math.atan2(endTangent.x, endTangent.z);
            this.scene.add(finishLine);
        }
    }

    _createFinishArch() {
        const finishT = CONFIG.RACE_DISTANCE / this.curveLength;
        if (finishT >= 1) return;
        const point = this.roadCurve.getPointAt(finishT);
        const tangent = this.roadCurve.getTangentAt(finishT);
        const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
        const halfW = CONFIG.ROAD_WIDTH / 2 + 1;

        // 拱门立柱
        const pillarGeo = new THREE.BoxGeometry(0.5, 6, 0.5);
        const pillarMat = new THREE.MeshToonMaterial({ color: 0xdd2222 });
        for (const side of [-1, 1]) {
            const pillar = new THREE.Mesh(pillarGeo, pillarMat);
            pillar.position.set(
                point.x + normal.x * side * halfW,
                point.y + 3,
                point.z + normal.z * side * halfW
            );
            this.scene.add(pillar);
        }
        // 拱门横梁
        const beamGeo = new THREE.BoxGeometry(CONFIG.ROAD_WIDTH + 2, 1, 0.5);
        const beamMat = new THREE.MeshToonMaterial({ color: 0xdd2222 });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(point.x, point.y + 6, point.z);
        const lookTarget = new THREE.Vector3(
            point.x + tangent.x, point.y + 6, point.z + tangent.z
        );
        beam.lookAt(lookTarget);
        this.scene.add(beam);

        // FINISH 文字牌
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#dd2222';
        ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 80px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('FINISH', 256, 64);
        const tex = new THREE.CanvasTexture(canvas);
        const signGeo = new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, 2);
        const signMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(point.x, point.y + 5.5, point.z);
        sign.lookAt(lookTarget.x, point.y + 5.5, lookTarget.z);
        this.scene.add(sign);

        // 彩旗装饰
        const flagColors = [0xff4444, 0x44ff44, 0x4444ff, 0xffff44, 0xff44ff];
        for (let i = -5; i <= 5; i++) {
            const flagGeo = new THREE.PlaneGeometry(0.4, 0.6);
            const flagMat = new THREE.MeshToonMaterial({
                color: flagColors[Math.abs(i) % flagColors.length],
                side: THREE.DoubleSide
            });
            const flag = new THREE.Mesh(flagGeo, flagMat);
            flag.position.set(
                point.x + normal.x * i * 1.2,
                point.y + 6.8,
                point.z + normal.z * i * 1.2
            );
            flag.rotation.set(0.3, Math.random() * Math.PI, 0);
            this.scene.add(flag);
        }
    }

    _createClouds() {
        this.clouds = [];
        const cloudGeo = new THREE.PlaneGeometry(60, 25);

        for (let i = 0; i < 15; i++) {
            const t = Math.random();
            const point = this.roadCurve.getPointAt(t);

            const canvas = document.createElement('canvas');
            canvas.width = 128;
            canvas.height = 64;
            const ctx = canvas.getContext('2d');
            // 画卡通云朵
            ctx.fillStyle = 'rgba(255,255,255,0.6)';
            const cx = 64, cy = 32;
            for (let j = 0; j < 5; j++) {
                const ox = (Math.random() - 0.5) * 50;
                const oy = (Math.random() - 0.5) * 15;
                const r = 15 + Math.random() * 15;
                ctx.beginPath();
                ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
                ctx.fill();
            }

            const tex = new THREE.CanvasTexture(canvas);
            const mat = new THREE.MeshBasicMaterial({
                map: tex,
                transparent: true,
                side: THREE.DoubleSide,
                depthWrite: false,
            });
            const cloud = new THREE.Mesh(cloudGeo, mat);
            cloud.position.set(
                point.x + (Math.random() - 0.5) * 200,
                80 + Math.random() * 40,
                point.z + (Math.random() - 0.5) * 200
            );
            cloud.rotation.x = -Math.PI / 2;
            cloud.userData.speed = 0.5 + Math.random() * 1.5;
            cloud.userData.baseX = cloud.position.x;
            this.scene.add(cloud);
            this.clouds.push(cloud);
        }
    }

    // 获取道路上某一位置的坐标和方向（带缓存）
    getPointAt(distance) {
        const t = Math.max(0, Math.min(1, distance / this.curveLength));
        return this.roadCurve.getPointAt(t);
    }

    getTangentAt(distance) {
        const t = Math.max(0, Math.min(1, distance / this.curveLength));
        return this.roadCurve.getTangentAt(t);
    }

    getNormalAt(distance) {
        const tangent = this.getTangentAt(distance);
        // 使用XZ平面投影的垂直向量作为道路横向法线
        // 这样在斜坡上也能正确计算横向位置（不参与Y轴计算）
        return new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    }

    getCurveLength() {
        return this.curveLength;
    }

    // 每帧更新：地面、灯光、雾效、云层跟随玩家
    update(playerDistance) {
        const pos = this.getPointAt(playerDistance);
        if (!pos) return;

        // 地面跟随
        if (this.ground) {
            this.ground.position.x = pos.x;
            this.ground.position.z = pos.z;
        }

        // 方向光跟随
        if (this.dirLight) {
            this.dirLight.position.set(pos.x + 100, 200, pos.z + 50);
            this.dirLight.target.position.set(pos.x, 0, pos.z);
            this.dirLight.target.updateMatrixWorld();
        }

        // 区域感知：渐变切换地面颜色和雾效
        const zone = this.getZoneAt(playerDistance);
        if (zone && this.ground) {
            const targetColor = new THREE.Color(zone.ground);
            this.ground.material.color.lerp(targetColor, 0.02);
        }
        if (zone && this.scene.fog) {
            const targetFog = new THREE.Color(zone.fog);
            this.scene.fog.color.lerp(targetFog, 0.02);
        }

        // 云层漂移
        if (this.clouds) {
            const time = Date.now() * 0.001;
            for (const cloud of this.clouds) {
                cloud.position.x = cloud.userData.baseX + Math.sin(time * cloud.userData.speed * 0.1) * 30;
            }
        }
    }
}
