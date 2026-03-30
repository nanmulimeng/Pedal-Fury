// 自行车模型和物理系统
import * as THREE from 'three';
import { CONFIG } from './config.js';

export class Bicycle {
    constructor(scene, color = 0xff0000, isPlayer = false) {
        this.scene = scene;
        this.isPlayer = isPlayer;
        this.group = new THREE.Group();

        // 状态
        this.speed = 0;           // km/h
        this.distance = 5;        // 沿道路的距离
        this.lateralOffset = 0;   // 横向偏移（-1到1，相对道路宽度）
        this.health = CONFIG.MAX_HEALTH;
        this.maxHealth = CONFIG.MAX_HEALTH;
        this.crashed = false;
        this.crashTimer = 0;
        this.leanAngle = 0;
        this.attackCooldown = 0;
        this.isAttacking = false;
        this.attackSide = 0; // -1左 1右
        this.attackTimer = 0;
        this.finished = false;
        this.finishTime = 0;
        this.rank = 0;
        this.pedalAngle = 0;

        // 能量/冲刺系统
        this.energy = 0;
        this.isBoosting = false;
        this.boostTimer = 0;
        this.isDrafting = false;

        // 道具系统
        this.heldItem = null;       // 当前持有道具
        this.shieldTimer = 0;       // 护盾剩余时间
        this.slowTimer = 0;         // 减速debuff剩余时间
        this.magnetTimer = 0;       // 磁铁吸附剩余时间
        this.invincibleTimer = 0;   // 无敌帧剩余时间（受伤后短暂无敌）

        this._buildModel(color);
        scene.add(this.group);
    }

    _buildModel(color) {
        // 内部容器旋转180°，使模型正面朝向+Z（lookAt方向）
        this.inner = new THREE.Group();
        this.inner.rotation.y = Math.PI;
        this.group.add(this.inner);

        // 卡通风格材质，更鲜艳的颜色
        const frameMat = new THREE.MeshToonMaterial({ color: color });
        const metalMat = new THREE.MeshToonMaterial({ color: 0xe0e0e0 });
        const darkMat = new THREE.MeshToonMaterial({ color: 0x111111 });
        const tireMat = new THREE.MeshToonMaterial({ color: 0x222222 });
        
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

        // 更粗的管材几何体
        const tubGeo = (len) => new THREE.CylinderGeometry(0.04, 0.04, len, 8);

        // === 车架 ===
        const frameGroup = new THREE.Group();
        
        // 下管（中轴到前管）
        const downTube = createToonMesh(tubGeo(1.1), frameMat);
        downTube.position.set(0, 0.55, -0.35);
        downTube.rotation.x = 0.55;
        frameGroup.add(downTube);

        // 上管（座管顶到前管）
        const topTube = createToonMesh(tubGeo(1.0), frameMat);
        topTube.position.set(0, 0.85, -0.25);
        topTube.rotation.x = 0.25;
        frameGroup.add(topTube);

        // 座管（中轴到座垫）
        const seatTube = createToonMesh(tubGeo(0.7), frameMat);
        seatTube.position.set(0, 0.7, 0.15);
        frameGroup.add(seatTube);

        // 后叉（中轴到后轮）
        const stayL = createToonMesh(tubGeo(0.7), frameMat);
        stayL.position.set(-0.08, 0.5, 0.45);
        stayL.rotation.x = -0.5;
        frameGroup.add(stayL);
        const stayR = createToonMesh(tubGeo(0.7), frameMat);
        stayR.position.set(0.08, 0.5, 0.45);
        stayR.rotation.x = -0.5;
        frameGroup.add(stayR);
        
        this.inner.add(frameGroup);

        // === 轮子（更厚重的卡通轮胎） ===
        const wheelGeo = new THREE.TorusGeometry(0.35, 0.06, 8, 16);
        this.frontWheel = createToonMesh(wheelGeo, tireMat);
        this.frontWheel.rotation.y = Math.PI / 2;
        this.frontWheel.position.set(0, 0.35, -0.85);
        this.inner.add(this.frontWheel);

        this.rearWheel = createToonMesh(wheelGeo, tireMat);
        this.rearWheel.rotation.y = Math.PI / 2;
        this.rearWheel.position.set(0, 0.35, 0.75);
        this.inner.add(this.rearWheel);

        // 轮毂内盘（替代纤细的辐条）
        const discGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.02, 16);
        const discMat = new THREE.MeshToonMaterial({ color: 0xcccccc });
        for (const wheel of [this.frontWheel, this.rearWheel]) {
            const disc = createToonMesh(discGeo, discMat);
            disc.rotation.x = Math.PI / 2;
            wheel.add(disc);
            
            // 轮毂装饰孔
            const holeMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
            for (let a = 0; a < 3; a++) {
                const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8), holeMat);
                hole.rotation.x = Math.PI / 2;
                hole.position.set(Math.cos(a * Math.PI * 2 / 3) * 0.18, Math.sin(a * Math.PI * 2 / 3) * 0.18, 0);
                wheel.add(hole);
            }
        }

        // === 前叉 ===
        const forkGeo = tubGeo(0.6);
        const forkL = createToonMesh(forkGeo, frameMat);
        forkL.position.set(-0.06, 0.6, -0.82);
        forkL.rotation.x = 0.15;
        this.inner.add(forkL);
        const forkR = createToonMesh(forkGeo, frameMat);
        forkR.position.set(0.06, 0.6, -0.82);
        forkR.rotation.x = 0.15;
        this.inner.add(forkR);

        // === 车把 ===
        const handleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8);
        const handle = createToonMesh(handleGeo, metalMat);
        handle.rotation.z = Math.PI / 2;
        handle.position.set(0, 1.0, -0.78);
        this.inner.add(handle);

        // 把手握把（加粗）
        const gripGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.15, 8);
        const gripMat = new THREE.MeshToonMaterial({ color: 0x111111 });
        const gripL = createToonMesh(gripGeo, gripMat);
        gripL.rotation.z = Math.PI / 2;
        gripL.position.set(-0.35, 1.0, -0.78);
        this.inner.add(gripL);
        const gripR = createToonMesh(gripGeo, gripMat);
        gripR.rotation.z = Math.PI / 2;
        gripR.position.set(0.35, 1.0, -0.78);
        this.inner.add(gripR);

        // === 座垫（更圆润宽大） ===
        const seatGeo = new THREE.BoxGeometry(0.25, 0.1, 0.35);
        const seat = createToonMesh(seatGeo, darkMat);
        seat.position.set(0, 1.08, 0.2);
        this.inner.add(seat);

        // === 踏板/曲柄 ===
        this.pedalGroup = new THREE.Group();
        this.pedalGroup.position.set(0, 0.35, 0.15);
        const crankGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6);
        const crank = createToonMesh(crankGeo, metalMat);
        crank.rotation.z = Math.PI / 2;
        this.pedalGroup.add(crank);

        const pedalGeo = new THREE.BoxGeometry(0.12, 0.03, 0.08);
        this.pedalL = createToonMesh(pedalGeo, darkMat);
        this.pedalL.position.set(-0.2, 0, 0);
        this.pedalGroup.add(this.pedalL);
        this.pedalR = createToonMesh(pedalGeo, darkMat);
        this.pedalR.position.set(0.2, 0, 0);
        this.pedalGroup.add(this.pedalR);
        this.inner.add(this.pedalGroup);

        // === 骑手（夸张比例：大头、粗壮四肢） ===
        this.rider = new THREE.Group();

        // 运动服躯干（梯形，倒三角身材）
        const torsoGeo = new THREE.CylinderGeometry(0.25, 0.15, 0.6, 8);
        const jerseyMat = new THREE.MeshToonMaterial({ color: color });
        const torso = createToonMesh(torsoGeo, jerseyMat);
        torso.position.set(0, 1.5, -0.05);
        torso.rotation.x = -0.4;
        
        // 衣服上的条纹装饰（用renderOrder避免z-fighting）
        const stripeGeo = new THREE.CylinderGeometry(0.26, 0.16, 0.12, 8);
        const stripeMat = new THREE.MeshToonMaterial({ color: 0xffffff, depthTest: true });
        stripeMat.polygonOffset = true;
        stripeMat.polygonOffsetFactor = -1;
        stripeMat.polygonOffsetUnits = -1;
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        torso.add(stripe);
        
        this.rider.add(torso);

        // 头（超大比例）
        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.95, -0.2);
        
        const headGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
        const skinColor = this.isPlayer ? 0xffddaa : 0xffcc99;
        const headMat = new THREE.MeshToonMaterial({ color: skinColor });
        const head = createToonMesh(headGeo, headMat);
        headGroup.add(head);

        // 骑行头盔（夸张流线型）
        const helmetGeo = new THREE.BoxGeometry(0.4, 0.2, 0.45);
        const helmetMat = new THREE.MeshToonMaterial({ color: color });
        const helmet = createToonMesh(helmetGeo, helmetMat);
        helmet.position.set(0, 0.15, -0.02);
        headGroup.add(helmet);
        
        // 护目镜
        const visorGeo = new THREE.BoxGeometry(0.36, 0.12, 0.1);
        const visorMat = new THREE.MeshToonMaterial({ color: 0x111122 });
        const visor = createToonMesh(visorGeo, visorMat);
        visor.position.set(0, 0.05, -0.18);
        headGroup.add(visor);

        this.rider.add(headGroup);

        // 粗壮的手臂
        const armGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8);
        const sleeveMat = new THREE.MeshToonMaterial({ color: color }); // 短袖
        
        this.leftArmGroup = new THREE.Group();
        this.leftArmGroup.position.set(-0.25, 1.6, -0.15);
        const leftArm = createToonMesh(armGeo, headMat);
        leftArm.position.set(0, -0.25, 0);
        const leftSleeve = createToonMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 8), sleeveMat);
        leftSleeve.position.set(0, -0.1, 0);
        this.leftArmGroup.add(leftArm);
        this.leftArmGroup.add(leftSleeve);
        this.leftArmGroup.rotation.x = -0.6;
        this.leftArmGroup.rotation.z = -0.1;
        this.rider.add(this.leftArmGroup);

        this.rightArmGroup = new THREE.Group();
        this.rightArmGroup.position.set(0.25, 1.6, -0.15);
        const rightArm = createToonMesh(armGeo, headMat);
        rightArm.position.set(0, -0.25, 0);
        const rightSleeve = createToonMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 8), sleeveMat);
        rightSleeve.position.set(0, -0.1, 0);
        this.rightArmGroup.add(rightArm);
        this.rightArmGroup.add(rightSleeve);
        this.rightArmGroup.rotation.x = -0.6;
        this.rightArmGroup.rotation.z = 0.1;
        this.rider.add(this.rightArmGroup);
        
        // 引用给动画用
        this.leftArm = this.leftArmGroup;
        this.rightArm = this.rightArmGroup;
        this.leftArmRestZ = -0.1;
        this.rightArmRestZ = 0.1;

        // 粗壮的腿
        const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.5, 8);
        const pantsMat = new THREE.MeshToonMaterial({ color: 0x222233 });
        
        this.leftLegGroup = new THREE.Group();
        this.leftLegGroup.position.set(-0.15, 1.1, 0.1);
        const leftLeg = createToonMesh(legGeo, pantsMat);
        leftLeg.position.set(0, -0.25, 0);
        // 鞋子
        const shoeGeo = new THREE.BoxGeometry(0.12, 0.1, 0.2);
        const shoeMat = new THREE.MeshToonMaterial({ color: 0xdddddd });
        const leftShoe = createToonMesh(shoeGeo, shoeMat);
        leftShoe.position.set(0, -0.5, -0.05);
        this.leftLegGroup.add(leftLeg);
        this.leftLegGroup.add(leftShoe);
        this.leftLegGroup.rotation.x = -0.8;
        this.rider.add(this.leftLegGroup);

        this.rightLegGroup = new THREE.Group();
        this.rightLegGroup.position.set(0.15, 1.1, 0.1);
        const rightLeg = createToonMesh(legGeo, pantsMat);
        rightLeg.position.set(0, -0.25, 0);
        const rightShoe = createToonMesh(shoeGeo, shoeMat);
        rightShoe.position.set(0, -0.5, -0.05);
        this.rightLegGroup.add(rightLeg);
        this.rightLegGroup.add(rightShoe);
        this.rightLegGroup.rotation.x = -0.4;
        this.rider.add(this.rightLegGroup);
        
        // 引用给动画用
        this.leftLeg = this.leftLegGroup;
        this.rightLeg = this.rightLegGroup;

        this.inner.add(this.rider);

        // 血量条（头顶）- 只给非玩家显示
        if (!this.isPlayer) {
            const barWidth = 0.8;
            const barHeight = 0.12;
            
            // 粗边框卡通血条背景
            const bgGeo = new THREE.PlaneGeometry(barWidth + 0.08, barHeight + 0.08);
            const bgMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
            this.healthBarBgOut = new THREE.Mesh(bgGeo, bgMat);
            this.healthBarBgOut.position.set(0, 0, -0.001);
            
            const inGeo = new THREE.PlaneGeometry(barWidth, barHeight);
            const inMat = new THREE.MeshBasicMaterial({ color: 0x333333, side: THREE.DoubleSide });
            this.healthBarBg = new THREE.Mesh(inGeo, inMat);
            this.healthBarBg.position.set(0, 0, 0);

            const hpGeo = new THREE.PlaneGeometry(barWidth, barHeight);
            const hpMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, side: THREE.DoubleSide });
            this.healthBar = new THREE.Mesh(hpGeo, hpMat);
            this.healthBar.position.set(0, 0, 0.002);

            this.healthBarGroup = new THREE.Group();
            this.healthBarGroup.add(this.healthBarBgOut);
            this.healthBarGroup.add(this.healthBarBg);
            this.healthBarGroup.add(this.healthBar);
            this.scene.add(this.healthBarGroup);
        }
    }

    update(dt, road, camera) {
        if (this.crashed) {
            this.crashTimer -= dt;
            if (this.crashTimer <= 0) {
                this.crashed = false;
                this.speed = 10;
                // 恢复后走正常更新路径
            } else {
                this._updatePosition(road);
                // 摔倒动画 - 应用到内部容器
                this.inner.rotation.z = Math.PI / 3;
                return;
            }
        }

        // 攻击动画（inner已旋转180°，左右臂映射和摆动方向需对应翻转）
        if (this.isAttacking) {
            this.attackTimer -= dt;
            const arm = this.attackSide < 0 ? this.leftArm : this.rightArm;
            const restZ = this.attackSide < 0 ? this.leftArmRestZ : this.rightArmRestZ;
            arm.rotation.z = restZ + Math.sin(this.attackTimer * 15) * 1.5 * this.attackSide;
            if (this.attackTimer <= 0) {
                this.isAttacking = false;
                arm.rotation.z = restZ;
            }
        }

        // 冷却
        if (this.attackCooldown > 0) {
            this.attackCooldown -= dt;
        }

        // 弹簧反弹效果（上下弹跳）
        if (this.springBounceTimer > 0) {
            this.springBounceTimer -= dt;
            const bounceHeight = Math.sin(this.springBounceTimer * Math.PI * 5) * 0.5;
            this.group.position.y += Math.max(0, bounceHeight);
        }

        // 轮子旋转
        const wheelSpeed = this.speed * dt * 0.3;
        this.frontWheel.rotation.x -= wheelSpeed;
        this.rearWheel.rotation.x -= wheelSpeed;

        // 踏板旋转动画
        if (this.speed > 1) {
            this.pedalAngle += this.speed * dt * 0.15;
            this.pedalGroup.rotation.x = -this.pedalAngle;
            // 腿部蹬踏动画
            this.leftLeg.rotation.x = -0.6 + Math.sin(this.pedalAngle) * 0.4;
            this.rightLeg.rotation.x = -0.6 + Math.sin(this.pedalAngle + Math.PI) * 0.4;
        }

        this._updatePosition(road);
        // 在lookAt之后应用倾斜到内部容器
        this.inner.rotation.z = -this.leanAngle * 0.15;
        this._updateHealthBar(camera);
    }

    _updatePosition(road) {
        // 根据distance获取道路位置
        const pos = road.getPointAt(this.distance);
        const tangent = road.getTangentAt(this.distance);
        const normal = road.getNormalAt(this.distance);

        // 计算世界坐标
        const lateralPos = this.lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);
        this.group.position.set(
            pos.x + normal.x * lateralPos,
            pos.y + 0.01,
            pos.z + normal.z * lateralPos
        );

        // 朝向
        const lookTarget = new THREE.Vector3(
            pos.x + tangent.x * 5 + normal.x * lateralPos,
            pos.y + tangent.y * 5,
            pos.z + tangent.z * 5 + normal.z * lateralPos
        );
        this.group.lookAt(lookTarget);
    }

    _updateHealthBar(camera) {
        if (!this.healthBarGroup) return;
        // 将血量条定位到自行车头顶
        const worldPos = this.group.position;
        this.healthBarGroup.position.set(worldPos.x, worldPos.y + 2.2, worldPos.z);

        const ratio = Math.max(0, this.health / this.maxHealth);
        this.healthBar.scale.x = ratio;
        this.healthBar.position.x = -(1 - ratio) * 0.4;
        // 颜色变化
        if (ratio > 0.5) {
            this.healthBar.material.color.setHex(0x00ff00);
        } else if (ratio > 0.25) {
            this.healthBar.material.color.setHex(0xffaa00);
        } else {
            this.healthBar.material.color.setHex(0xff0000);
        }
        // 血量条面向摄像机
        if (camera) {
            this.healthBarGroup.lookAt(camera.position);
        }
    }

    startAttack(side) {
        if (this.attackCooldown > 0 || this.isAttacking || this.crashed) return false;
        this.isAttacking = true;
        this.attackSide = side;
        this.attackTimer = 0.3;
        this.attackCooldown = CONFIG.ATTACK_COOLDOWN;
        return true;
    }

    takeDamage(amount, fromSide) {
        this.health -= amount;
        // 被击中横向推移
        this.lateralOffset += fromSide * 0.05;
        this.lateralOffset = THREE.MathUtils.clamp(this.lateralOffset, -1, 1);

        if (this.health <= 0) {
            this.health = 0;
            this.crash();
        }
    }

    crash() {
        this.crashed = true;
        this.crashTimer = CONFIG.CRASH_RECOVERY_TIME;
        this.speed *= CONFIG.CRASH_SPEED_LOSS;
        this.health = CONFIG.MAX_HEALTH * 0.5; // 摔倒后恢复半血
    }

    getWorldPosition() {
        return this.group.position.clone();
    }

    dispose() {
        this.scene.remove(this.group);
        if (this.healthBarGroup) {
            this.scene.remove(this.healthBarGroup);
        }
    }
}
