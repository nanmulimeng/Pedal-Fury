// 主游戏入口
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { InputManager } from './input.js';
import { Road } from './road.js';
import { Bicycle } from './motorcycle.js';
import { OpponentManager } from './opponent.js';
import { CombatSystem } from './combat.js';
import { TrafficSystem } from './traffic.js';
import { HUD } from './hud.js';
import { ParticleSystem } from './particles.js';
import { ItemSystem } from './items.js';
import { AudioSystem } from './audio.js';
import { HazardSystem } from './hazards.js';
import { EventSystem } from './events.js';
import { SaveSystem } from './save.js';
import { CHARACTERS, ACHIEVEMENTS } from './config.js';

class Game {
    constructor() {
        this.state = 'menu'; // menu, charSelect, countdown, racing, finished
        this.clock = new THREE.Clock();
        this.input = new InputManager();
        this.audio = new AudioSystem();
        this.save = new SaveSystem();
        this.finishOrder = [];
        this.selectedChar = null;
        this.raceAchievements = [];  // 本局解锁的成就
        this.wasHitThisRace = false;
        this.usedItemTypes = new Set();

        // 漂移状态
        this.isDrifting = false;
        this.driftTimer = 0;
        this.driftBoostTimer = 0;

        // 大招状态
        this.ultimateActive = false;
        this.ultimateTimer = 0;

        // 完美起步
        this.perfectStartReady = false;
        this.perfectStartTime = 0;

        // 空中特技
        this.airTrickDone = false;

        this._initRenderer();
        this._initCamera();
        this._showMenu();
    }

    _initRenderer() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x87CEEB);
        this.renderer.shadowMap.enabled = true;
        document.getElementById('game-container').appendChild(this.renderer.domElement);

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    _initCamera() {
        this.camera = new THREE.PerspectiveCamera(
            65, window.innerWidth / window.innerHeight, 0.5, 600
        );
        this.camera.position.set(0, 5, -10);
    }

    _showMenu() {
        document.getElementById('menu-screen').style.display = 'flex';
        document.getElementById('result-screen').style.display = 'none';
        document.getElementById('char-select').style.display = 'none';
        document.getElementById('achievements-screen').style.display = 'none';
        document.getElementById('hud').style.display = 'none';
        const sl = document.getElementById('speed-lines');
        if (sl) sl.style.opacity = '0';

        // 显示统计
        const statsEl = document.getElementById('menu-stats');
        if (statsEl) {
            const d = this.save.data;
            statsEl.textContent = `比赛: ${d.totalRaces} | 冠军: ${d.totalWins} | 金币: $${d.coins}`;
        }

        this._cleanupMenuHandlers();

        const startBtn = document.getElementById('start-btn');
        this._menuClickHandler = () => {
            this._cleanupMenuHandlers();
            this._showCharSelect();
        };
        startBtn.addEventListener('click', this._menuClickHandler);

        // 成就按钮
        const achBtn = document.getElementById('achievements-btn');
        this._achClickHandler = () => {
            this._cleanupMenuHandlers();
            this._showAchievements();
        };
        if (achBtn) achBtn.addEventListener('click', this._achClickHandler);

        this._menuKeyHandler = (e) => {
            if (e.code === 'Enter' || e.code === 'Space') {
                this._cleanupMenuHandlers();
                this._showCharSelect();
            }
        };
        window.addEventListener('keydown', this._menuKeyHandler);

        if (!this.scene) {
            this.scene = new THREE.Scene();
            this.scene.fog = new THREE.Fog(0x87CEEB, 100, 500);
            const light = new THREE.AmbientLight(0xffffff, 0.8);
            this.scene.add(light);
        }
        this._menuAnimate();
    }

    _cleanupMenuHandlers() {
        const startBtn = document.getElementById('start-btn');
        if (this._menuClickHandler) {
            startBtn.removeEventListener('click', this._menuClickHandler);
            this._menuClickHandler = null;
        }
        if (this._menuKeyHandler) {
            window.removeEventListener('keydown', this._menuKeyHandler);
            this._menuKeyHandler = null;
        }
        const achBtn = document.getElementById('achievements-btn');
        if (this._achClickHandler && achBtn) {
            achBtn.removeEventListener('click', this._achClickHandler);
            this._achClickHandler = null;
        }
    }

    // ===== 角色选择界面 =====
    _showCharSelect() {
        document.getElementById('menu-screen').style.display = 'none';
        document.getElementById('char-select').style.display = 'flex';

        const grid = document.getElementById('char-grid');
        const detail = document.getElementById('char-detail');
        grid.innerHTML = '';

        let selected = this.save.getSelectedChar();

        const statColors = { speed: '#00ccff', power: '#ff4444', defense: '#44ff44', energy: '#ffcc00' };
        const statNames = { speed: '速度', power: '力量', defense: '防御', energy: '能量' };

        const renderDetail = (char) => {
            detail.innerHTML = `
                <div class="char-detail-name">${char.icon} ${char.name}</div>
                <div class="char-detail-ult">大招: ${char.ultDesc}</div>
                <div class="char-detail-desc">${char.desc}</div>
            `;
        };

        CHARACTERS.forEach(char => {
            const card = document.createElement('div');
            const unlocked = this.save.isCharUnlocked(char.id);
            card.className = 'char-card' + (char.id === selected ? ' selected' : '') + (!unlocked ? ' locked' : '');
            let statsHTML = '<div class="char-stats">';
            for (const [key, val] of Object.entries(char.stats)) {
                statsHTML += `<div class="char-stat-row"><span>${statNames[key]}</span><div class="char-stat-bar"><div class="char-stat-fill" style="width:${val*20}%;background:${statColors[key]}"></div></div></div>`;
            }
            statsHTML += '</div>';
            card.innerHTML = `<div class="char-icon">${char.icon}</div><div class="char-name">${char.name}</div><div class="char-desc">${char.desc}</div>${statsHTML}`;
            card.addEventListener('click', () => {
                if (!unlocked) return;
                selected = char.id;
                grid.querySelectorAll('.char-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                renderDetail(char);
            });
            grid.appendChild(card);
            if (char.id === selected) renderDetail(char);
        });

        // 按钮
        const backBtn = document.getElementById('char-back-btn');
        const confirmBtn = document.getElementById('char-confirm-btn');
        const onBack = () => { cleanup(); this._showMenu(); };
        const onConfirm = () => {
            cleanup();
            this.save.selectChar(selected);
            this.selectedChar = CHARACTERS.find(c => c.id === selected);
            document.getElementById('char-select').style.display = 'none';
            this._startRace();
        };
        const cleanup = () => {
            backBtn.removeEventListener('click', onBack);
            confirmBtn.removeEventListener('click', onConfirm);
        };
        backBtn.addEventListener('click', onBack);
        confirmBtn.addEventListener('click', onConfirm);
    }

    // ===== 成就界面 =====
    _showAchievements() {
        document.getElementById('menu-screen').style.display = 'none';
        document.getElementById('achievements-screen').style.display = 'flex';
        const grid = document.getElementById('ach-grid');
        grid.innerHTML = '';
        const achs = this.save.getAchievements();
        achs.forEach(a => {
            const card = document.createElement('div');
            card.className = 'ach-card' + (a.unlocked ? ' unlocked' : '');
            card.innerHTML = `<div class="ach-icon">${a.icon}</div><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div>`;
            grid.appendChild(card);
        });
        const backBtn = document.getElementById('ach-back-btn');
        const onBack = () => { backBtn.removeEventListener('click', onBack); document.getElementById('achievements-screen').style.display = 'none'; this._showMenu(); };
        backBtn.addEventListener('click', onBack);
    }

    _menuAnimate() {
        if (this.state !== 'menu') return;
        this._menuRafId = requestAnimationFrame(() => this._menuAnimate());
        this.renderer.render(this.scene, this.camera);
    }

    _cancelMenuAnimation() {
        if (this._menuRafId) {
            cancelAnimationFrame(this._menuRafId);
            this._menuRafId = null;
        }
    }

    _startRace() {
        this._cancelMenuAnimation();
        this.state = 'countdown';
        document.getElementById('menu-screen').style.display = 'none';
        document.getElementById('result-screen').style.display = 'none';
        document.getElementById('char-select').style.display = 'none';

        // 停止旧BGM
        this.audio.stopBGM();

        // 确保有选中角色
        if (!this.selectedChar) {
            this.selectedChar = CHARACTERS.find(c => c.id === this.save.getSelectedChar()) || CHARACTERS[0];
        }
        const char = this.selectedChar;

        // 清理旧场景和系统
        if (this.opponents) this.opponents.dispose();
        if (this.traffic) this.traffic.dispose();
        if (this.items) this.items.dispose();
        if (this.particles) this.particles.dispose();
        if (this.player) this.player.dispose();
        if (this.scene) {
            while (this.scene.children.length > 0) {
                this.scene.remove(this.scene.children[0]);
            }
        }
        this.scene = new THREE.Scene();

        // 创建游戏世界
        this.road = new Road(this.scene);
        this.player = new Bicycle(this.scene, char.color, true);
        this.player.distance = 5;
        this.player.lateralOffset = 0;

        // 应用角色属性修正
        this.charSpeedMult = 0.9 + char.stats.speed * 0.04;   // 0.98 ~ 1.1
        this.charPowerMult = 0.8 + char.stats.power * 0.08;   // 0.96 ~ 1.2
        this.charDefenseMult = 1.1 - char.stats.defense * 0.04; // 0.94 ~ 0.98 (受伤减少)
        this.charEnergyMult = 0.8 + char.stats.energy * 0.08; // 0.96 ~ 1.12

        this.opponents = new OpponentManager(this.scene, this.road);
        const comboTime = (this.selectedChar && this.selectedChar.passive === 'comboExtend') ? 5.0 : 3.0;
        this.combat = new CombatSystem(comboTime, this.charDefenseMult || 1, this.charPowerMult || 1);
        this.traffic = new TrafficSystem(this.scene, this.road);
        this.particles = new ParticleSystem(this.scene);
        this.items = new ItemSystem(this.scene, this.road);
        this.hazards = new HazardSystem(this.scene, this.road);
        this.events = new EventSystem();
        this.hud = new HUD();
        this.hud.setMinimapData(this.road.getMinimapData());
        this.speedLinesEl = document.getElementById('speed-lines');
        this.finishOrder = [];
        this.raceTime = 0;
        this.cameraShake = 0;
        this.pedalSoundTimer = 0;
        this.chargeTimer = 0;
        this.chargeSide = 0;
        this.isAirborne = false;
        this.airborneTimer = 0;
        this.lastEventId = null;
        this.boostPadCooldown = 0;
        this._fireworkTimer = undefined;
        this.hitFlashEl = document.getElementById('hit-flash');
        this.dealFlashEl = document.getElementById('deal-flash');

        // 缓存DOM元素（避免每帧查询）
        this._driftEl = document.getElementById('drift-indicator');
        this._ultEl = document.getElementById('ult-ready');
        this._achPopup = document.getElementById('achievement-popup');

        // 重置新系统状态
        this.isDrifting = false;
        this.driftTimer = 0;
        this.driftBoostTimer = 0;
        this.ultimateActive = false;
        this.ultimateTimer = 0;
        this.raceAchievements = [];
        this.wasHitThisRace = false;
        this.usedItemTypes = new Set();
        this.airTrickDone = false;
        this.perfectStartReady = false;
        this.save.resetItemsUsed();

        // 音频
        this.audio.resume();
        this.audio.startWind();

        // 初始位置
        this.player.update(0.016, this.road, this.camera);
        this.opponents.update(0.016, this.player.distance, this.player.lateralOffset, this.player.speed, this.camera);

        // HUD显示
        this.hud.show();

        // 倒计时
        this._countdown();
    }

    _countdown() {
        const overlay = document.getElementById('countdown-overlay');
        overlay.style.display = 'flex';
        let count = 3;
        this.perfectStartReady = false;
        this.perfectStartTime = 0;

        const countEl = document.getElementById('countdown-number');
        countEl.textContent = count;

        const renderDuringCountdown = () => {
            if (this.state !== 'countdown') return;
            this._countdownRafId = requestAnimationFrame(renderDuringCountdown);
            this.road.update(this.player.distance);
            this._updateCamera(0.016);
            this.renderer.render(this.scene, this.camera);
        };
        this._countdownRafId = requestAnimationFrame(renderDuringCountdown);

        this._perfectStartPressed = false;
        this._perfectStartPressTime = 0;
        this._perfectStartHandler = (e) => {
            if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !this._perfectStartPressed) {
                this._perfectStartPressed = true;
                this._perfectStartPressTime = performance.now();
            }
        };
        window.addEventListener('keydown', this._perfectStartHandler);

        this.audio.playCountdown(false);
        const timer = setInterval(() => {
            count--;
            if (count > 0) {
                countEl.textContent = count;
                this.audio.playCountdown(false);
            } else if (count === 0) {
                countEl.textContent = 'GO!';
                countEl.style.color = '#44ff88';
                this.audio.playCountdown(true);
                this.perfectStartReady = true;
                this.perfectStartTime = performance.now();
                // 重置按键追踪，只有GO!后的按键才算
                this._perfectStartPressed = false;
            } else {
                clearInterval(timer);
                if (this._countdownRafId) {
                    cancelAnimationFrame(this._countdownRafId);
                    this._countdownRafId = null;
                }
                overlay.style.display = 'none';
                countEl.style.color = '#ffcc00';
                this.state = 'racing';
                this.clock.start();
                this.audio.startBGM();

                // 清理完美起步监听器
                if (this._perfectStartHandler) {
                    window.removeEventListener('keydown', this._perfectStartHandler);
                    this._perfectStartHandler = null;
                }

                // 完美起步检测：在GO!后0.3s内按下W才算
                if (this.perfectStartReady && this._perfectStartPressed) {
                    const pressDelay = (this._perfectStartPressTime - this.perfectStartTime) / 1000;
                    if (pressDelay >= 0 && pressDelay <= CONFIG.PERFECT_START_WINDOW) {
                        this.player.speed = CONFIG.MAX_SPEED * CONFIG.PERFECT_START_BOOST;
                        this.player.isBoosting = true;
                        this.player.boostTimer = 1.5;
                        this.hud.showMessage('⚡ 完美起步!', 1.5);
                        this.cameraShake = 0.5;
                        this.audio.playBoost();
                    }
                }

                this._gameLoop();
            }
        }, 1000);
    }

    _gameLoop() {
        if (this.state !== 'racing' && this.state !== 'finished') return;
        requestAnimationFrame(() => this._gameLoop());

        const dt = Math.min(this.clock.getDelta(), 0.05);
        this.raceTime += dt;

        if (this.state === 'racing') {
            this._updateAirTrick(dt);
            this._updateHeavyAttack(dt);
            this._updateDrift(dt);
            this._updateUltimate(dt);
            this._updatePlayer(dt);
            this._updateDrafting(dt);
            this.opponents.update(dt, this.player.distance, this.player.lateralOffset, this.player.speed, this.camera);
            this.combat.update(dt, this.player, this.opponents.getOpponents());
            this._handleCombatFeedback();
            this.traffic.update(dt, this.player.distance);
            this._checkTrafficCollision();
            this.items.update(dt, this.player.distance, this.player.lateralOffset, this.player, this.opponents.getOpponents());
            this._checkItemPickup();
            this._checkTrapCollision();
            this.hazards.update(dt);
            this._checkHazards(dt);
            this.events.update(dt);
            this._applyEvents(dt);
            this._updateRanking();
            this._checkFinish();
            this._checkAchievements();
        } else if (this.state === 'finished') {
            this.opponents.update(dt, this.player.distance, this.player.lateralOffset, this.player.speed, this.camera);
            this._updateRanking();
            // 完赛烟花持续释放
            if (this._fireworkTimer !== undefined) {
                this._fireworkTimer += dt;
                if (this._fireworkTimer > 0.4) {
                    this._fireworkTimer = 0;
                    this.particles.emitFireworks(this.player.getWorldPosition());
                }
            }
        }

        // 粒子和骑行特效
        this.particles.update(dt);
        if (this.state === 'racing' && !this.player.crashed) {
            const playerPos = this.player.getWorldPosition();
            this.particles.emitDust(playerPos, this.player.speed);
            if (this.player.isBoosting) {
                const tangent = this.road.getTangentAt(this.player.distance);
                this.particles.emitBoostTrail(playerPos, tangent);
            }
            // 踩踏音效
            this.pedalSoundTimer -= dt;
            if (this.pedalSoundTimer <= 0 && this.player.speed > 5) {
                this.audio.playPedal(this.player.speed);
                this.pedalSoundTimer = 0.3 - (this.player.speed / CONFIG.MAX_SPEED) * 0.15;
            }
            this.audio.updateWind(this.player.speed);
        }

        this.road.update(this.player.distance);
        this._updateCamera(dt);
        this._updateHUD(dt);
        this.renderer.render(this.scene, this.camera);
    }

    _updatePlayer(dt) {
        if (this.player.crashed) {
            this.player.update(dt, this.road, this.camera);
            return;
        }

        // 减速debuff倒计时
        if (this.player.slowTimer > 0) {
            this.player.slowTimer -= dt;
        }

        // 护盾倒计时
        if (this.player.shieldTimer > 0) {
            this.player.shieldTimer -= dt;
        }

        // 磁铁倒计时
        if (this.player.magnetTimer > 0) {
            this.player.magnetTimer -= dt;
        }

        // 冲刺倒计时
        if (this.player.isBoosting) {
            this.player.boostTimer -= dt;
            if (this.player.boostTimer <= 0) {
                this.player.isBoosting = false;
                this.hud.showBoostEffect(false);
            }
        }

        // 加速/刹车（漂移中不额外刹车，由漂移系统控制减速）
        if (this.input.accelerate) {
            this.player.speed += CONFIG.ACCELERATION * dt;
        } else if (this.input.brake && !this.isDrifting) {
            this.player.speed -= CONFIG.BRAKING * dt;
        } else if (!this.isDrifting) {
            this.player.speed -= CONFIG.FRICTION * dt;
        }

        // 最大速度（受冲刺、减速和角色属性影响）
        let maxSpd = CONFIG.MAX_SPEED * (this.charSpeedMult || 1);
        if (this.player.isBoosting) {
            maxSpd *= CONFIG.BOOST_SPEED_MULT;
        }
        if (this.player.slowTimer > 0) {
            maxSpd *= 0.5;
        }
        if (this.player.isDrafting && !this.player.isBoosting) {
            maxSpd *= CONFIG.DRAFT_SPEED_BONUS;
        }
        this.player.speed = THREE.MathUtils.clamp(this.player.speed, 0, maxSpd);

        // 前进
        const mps = this.player.speed / 3.6;
        this.player.distance += mps * dt;

        // 高速骑行积攒能量（角色能量属性加成）
        if (this.player.speed > CONFIG.MAX_SPEED * 0.7) {
            const energyMult = this.charEnergyMult || 1;
            this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                this.player.energy + CONFIG.ENERGY_GAIN_SPEED * energyMult * dt);
        }

        // 冲刺激活（Shift键）
        if (this.input.boost && !this.player.isBoosting && this.player.energy >= CONFIG.BOOST_COST) {
            this.player.energy -= CONFIG.BOOST_COST;
            this.player.isBoosting = true;
            let boostDur = CONFIG.BOOST_DURATION;
            if (this.selectedChar && this.selectedChar.passive === 'boostRange') boostDur *= 1.5;
            this.player.boostTimer = boostDur;
            this.audio.playBoost();
            this.hud.showBoostEffect(true);
            this.hud.showMessage('⚡ 冲刺!', 1);
        }

        // 使用道具（空格键）
        if (this.input.useItem && this.player.heldItem) {
            this._useItem(this.player.heldItem);
            this.player.heldItem = null;
            this.hud.updateItem(null);
        }

        // 左右移动
        const steerAmount = CONFIG.STEERING_SPEED * dt / (CONFIG.ROAD_WIDTH / 2);
        if (this.input.left) {
            this.player.lateralOffset -= steerAmount;
            this.player.leanAngle = THREE.MathUtils.lerp(this.player.leanAngle, -1, dt * 5);
        } else if (this.input.right) {
            this.player.lateralOffset += steerAmount;
            this.player.leanAngle = THREE.MathUtils.lerp(this.player.leanAngle, 1, dt * 5);
        } else {
            this.player.leanAngle = THREE.MathUtils.lerp(this.player.leanAngle, 0, dt * 5);
        }
        this.player.lateralOffset = THREE.MathUtils.clamp(this.player.lateralOffset, -1, 1);

        // 如果偏离路面太多则减速
        if (Math.abs(this.player.lateralOffset) > 0.9) {
            this.player.speed *= Math.pow(0.3, dt);
        }

        // 攻击（蓄力中不触发普攻，空中不允许普攻）
        if (this.chargeTimer <= 0 && !this.isAirborne) {
            if (this.input.attackLeft) {
                this.player.startAttack(-1);
            }
            if (this.input.attackRight) {
                this.player.startAttack(1);
            }
        }

        this.player.update(dt, this.road, this.camera);
    }

    _checkTrafficCollision() {
        if (this.player.crashed) return;
        if (this.isAirborne) return; // 空中免疫
        if (this.player.shieldTimer > 0) return; // 护盾保护
        if (this.traffic.checkCollision(this.player.distance, this.player.lateralOffset)) {
            this.player.crash();
            this.particles.emitCrashDebris(this.player.getWorldPosition());
            this.audio.playCrash();
            this.hud.showMessage('💥 撞车了！', 2);
        }
    }

    _updateDrafting(dt) {
        this.player.isDrafting = false;
        for (const opp of this.opponents.getOpponents()) {
            if (opp.crashed || opp.finished) continue;
            const distAhead = opp.distance - this.player.distance;
            if (distAhead > 1 && distAhead < CONFIG.DRAFT_DISTANCE) {
                const latDist = Math.abs(opp.lateralOffset - this.player.lateralOffset);
                if (latDist < CONFIG.DRAFT_LATERAL) {
                    this.player.isDrafting = true;
                    this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                        this.player.energy + CONFIG.ENERGY_GAIN_DRAFT * dt);
                    break;
                }
            }
        }
    }

    _checkItemPickup() {
        if (this.player.heldItem) return; // 已有道具
        const item = this.items.checkPickup(this.player.distance, this.player.lateralOffset);
        if (item) {
            this.player.heldItem = item;
            this.hud.updateItem(item);
            this.particles.emitPickup(this.player.getWorldPosition());
            this.audio.playPickup();
            this.hud.showMessage(`${item.emoji} 获得 ${item.name}！按F使用`, 1.5);
        }
    }

    _checkTrapCollision() {
        // 玩家踩陷阱
        if (!this.player.crashed && !this.isAirborne && this.player.shieldTimer <= 0) {
            if (this.items.checkTrapHit(this.player.distance, this.player.lateralOffset)) {
                this.player.crash();
                this.particles.emitCrashDebris(this.player.getWorldPosition());
                this.audio.playCrash();
                this.hud.showMessage('🍌 踩到香蕉皮！', 2);
            }
        }
        // AI踩陷阱
        for (const opp of this.opponents.getOpponents()) {
            if (opp.crashed || opp.finished) continue;
            if (this.items.checkTrapHit(opp.distance, opp.lateralOffset)) {
                opp.crash();
                this.particles.emitCrashDebris(opp.getWorldPosition());
                this.audio.playCrash();
            }
        }
    }

    _useItem(item) {
        this.usedItemTypes.add(item.id);
        this.save.updateStats('itemUsed', item.id);
        switch (item.id) {
            case 'speed':
                this.player.isBoosting = true;
                this.player.boostTimer = CONFIG.BOOST_DURATION * 1.5;
                this.audio.playBoost();
                this.hud.showBoostEffect(true);
                this.hud.showMessage('⚡ 极速冲刺！', 1.5);
                break;
            case 'shield':
                this.player.shieldTimer = 5;
                this.hud.showMessage('🛡️ 护盾启动！5秒', 1.5);
                break;
            case 'banana':
                this.items.dropBanana(
                    this.player.distance - 3,
                    this.player.lateralOffset
                );
                this.hud.showMessage('🍌 丢出香蕉皮！', 1);
                break;
            case 'lightning':
                this.audio.playLightning();
                for (const opp of this.opponents.getOpponents()) {
                    if (!opp.crashed && !opp.finished) {
                        const distDiff = opp.distance - this.player.distance;
                        if (distDiff > 0 && distDiff < 80) {
                            opp.slowTimer = 3;
                            opp.speed *= 0.3;
                            this.particles.emitSparks(opp.getWorldPosition());
                        }
                    }
                }
                this.hud.showMessage('⚡ 闪电！前方减速！', 1.5);
                break;
            case 'oil':
                // 油瓶：在身后留下减速区域（复用香蕉皮掉落机制）
                this.items.dropBanana(this.player.distance - 5, this.player.lateralOffset);
                this.items.dropBanana(this.player.distance - 7, this.player.lateralOffset);
                this.hud.showMessage('🛢️ 油瓶洒落！', 1);
                break;
            case 'spring':
                // 弹簧：弹飞身边的对手
                this.audio.playCrash();
                this.cameraShake = 0.8;
                for (const opp of this.opponents.getOpponents()) {
                    if (opp.crashed || opp.finished) continue;
                    const dist = Math.abs(opp.distance - this.player.distance);
                    if (dist < CONFIG.ATTACK_RANGE * 2) {
                        opp.speed *= 0.2;
                        opp.lateralOffset += (Math.random() - 0.5) * 0.8;
                        opp.lateralOffset = Math.max(-1, Math.min(1, opp.lateralOffset));
                        this.particles.emitCrashDebris(opp.getWorldPosition());
                        if (Math.abs(opp.lateralOffset) > 0.9) opp.crash();
                    }
                }
                this.hud.showMessage('🔩 弹簧弹射！', 1.5);
                break;
            case 'magnet':
                // 磁铁：5秒内自动吸取前方能量球和血包
                this.player.magnetTimer = 5;
                this.hud.showMessage('🧲 磁铁吸附! 5秒', 1.5);
                break;
        }
    }

    // ===== 蓄力重击系统 =====
    _updateHeavyAttack(dt) {
        if (this.player.crashed || this.isAirborne) {
            this.chargeTimer = 0;
            return;
        }

        const chargingL = this.input.chargingLeft;
        const chargingR = this.input.chargingRight;

        if (chargingL || chargingR) {
            this.chargeSide = chargingL ? -1 : 1;
            this.chargeTimer += dt;
            // 消费掉justPressed，防止蓄力结束后误触普攻
            // 调用 wasJustPressed 会清除标志位
            if (this.input.attackLeft) { /* consumed */ }
            if (this.input.attackRight) { /* consumed */ }
            // 蓄力视觉反馈：摄像机轻微震动
            if (this.chargeTimer > 0.3) {
                this.cameraShake = Math.min(this.chargeTimer * 0.15, 0.3);
            }
        } else if (this.chargeTimer > 0) {
            // 松开按键：根据蓄力时长决定攻击类型
            if (this.chargeTimer >= CONFIG.HEAVY_ATTACK_CHARGE) {
                this._releaseHeavyAttack(this.chargeSide);
            } else {
                // 短按：触发普通攻击
                this.player.startAttack(this.chargeSide);
            }
            this.chargeTimer = 0;
        }
    }

    _releaseHeavyAttack(side) {
        this.audio.playCrash(); // 重击音效
        this.cameraShake = 1.5;
        this.hud.showMessage('💥 重击！', 1);
        // 强制触发攻击动画（绕过冷却）
        this.player.attackCooldown = 0;
        this.player.isAttacking = false;
        this.player.startAttack(side);

        let heavyRange = CONFIG.ATTACK_RANGE * 1.5;
        if (this.selectedChar && this.selectedChar.passive === 'heavyRange') heavyRange *= 2;

        for (const opp of this.opponents.getOpponents()) {
            if (opp.crashed || opp.finished) continue;
            const distAlong = Math.abs(opp.distance - this.player.distance);
            if (distAlong > heavyRange) continue;

            const lateralDiff = opp.lateralOffset - this.player.lateralOffset;
            if (side > 0 && lateralDiff < 0) continue;
            if (side < 0 && lateralDiff > 0) continue;
            if (Math.abs(lateralDiff) > 0.5 || Math.abs(lateralDiff) < 0.02) continue;

            // 重击命中！
            const heavyDmg = Math.floor(CONFIG.HEAVY_ATTACK_DAMAGE * (this.charPowerMult || 1));
            opp.takeDamage(heavyDmg, side);
            opp.lateralOffset += side * CONFIG.HEAVY_ATTACK_KNOCKBACK;
            opp.speed *= 0.5;
            this.particles.emitCrashDebris(opp.getWorldPosition());
            this.particles.emitSparks(opp.getWorldPosition());
            this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                this.player.energy + CONFIG.ENERGY_GAIN_ATTACK * 2);

            // 如果被打到路边直接摔车
            if (Math.abs(opp.lateralOffset) > 0.95) {
                opp.crash();
                this.hud.showMessage('💀 击飞！', 1.5);
            }
        }
    }

    // ===== 漂移系统 =====
    _updateDrift(dt) {
        if (this.player.crashed) {
            this.isDrifting = false;
            this.driftTimer = 0;
            if (this._driftEl) this._driftEl.style.display = 'none';
            return;
        }

        // 漂移触发：刹车 + 转向 + 足够速度
        const braking = this.input.brake;
        const turning = this.input.left || this.input.right;
        const fastEnough = this.player.speed >= CONFIG.DRIFT_MIN_SPEED;

        if (braking && turning && fastEnough && !this.isDrifting) {
            this.isDrifting = true;
            this.driftTimer = 0;
            this.audio.playDrift();
        }

        if (this.isDrifting) {
            if (!braking || !turning || this.player.speed < CONFIG.DRIFT_MIN_SPEED * 0.5) {
                // 结束漂移 → 加速
                this.isDrifting = false;
                if (this.driftTimer > 0.3) {
                    let mult = CONFIG.DRIFT_BOOST;
                    if (this.selectedChar && this.selectedChar.passive === 'driftMaster') mult *= 1.3;
                    this.player.speed = Math.min(this.player.speed * mult, CONFIG.MAX_SPEED * 1.5);
                    this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + CONFIG.DRIFT_ENERGY_GAIN);
                    this.driftBoostTimer = CONFIG.DRIFT_BOOST_DURATION;
                    this.hud.showMessage('🌀 漂移加速!', 0.8);
                    this.audio.playBoost();
                }
                this.driftTimer = 0;
                if (this._driftEl) this._driftEl.style.display = 'none';
            } else {
                this.driftTimer += dt;
                // 漂移中减速更少
                this.player.speed -= CONFIG.FRICTION * 0.3 * dt;
                if (this._driftEl) this._driftEl.style.display = 'block';
                // 成就检测：长漂移
                if (this.driftTimer >= 3) {
                    const unlocks = this.save.checkAchievement('longDrift', true);
                    this._showAchievementPopups(unlocks);
                }
            }
        }

        // 漂移加速倒计时
        if (this.driftBoostTimer > 0) {
            this.driftBoostTimer -= dt;
        }
    }

    // ===== 大招系统 =====
    _updateUltimate(dt) {
        // 大招持续中
        if (this.ultimateActive) {
            this.ultimateTimer -= dt;
            if (this.ultimateTimer <= 0) {
                this.ultimateActive = false;
                if (this._ultEl) this._ultEl.style.display = 'none';
            }
            return;
        }

        // 能量满时显示提示
        if (this.player.energy >= CONFIG.ULTIMATE_COST) {
            if (this._ultEl) this._ultEl.style.display = 'block';
            // 按R释放大招
            if (this.input.ultimate) {
                this._activateUltimate();
            }
        } else {
            if (this._ultEl) this._ultEl.style.display = 'none';
        }
    }

    _activateUltimate() {
        if (!this.selectedChar || this.player.energy < CONFIG.ULTIMATE_COST) return;
        this.player.energy = 0;
        this.ultimateActive = true;
        this.ultimateTimer = CONFIG.ULTIMATE_DURATION;
        this.cameraShake = 2.0;
        this.audio.playUltimate();

        const char = this.selectedChar;
        let koCount = 0;

        switch (char.ultimate) {
            case 'lightningDash':
                // 闪电冲锋：极速+撞飞前方对手
                this.player.speed = CONFIG.MAX_SPEED * 2;
                this.player.isBoosting = true;
                this.player.boostTimer = CONFIG.ULTIMATE_DURATION;
                this.hud.showMessage('⚡ 闪电冲锋!', 2);
                for (const opp of this.opponents.getOpponents()) {
                    if (opp.crashed || opp.finished) continue;
                    const dist = opp.distance - this.player.distance;
                    if (dist > 0 && dist < 50) {
                        opp.takeDamage(Math.floor(CONFIG.HEAVY_ATTACK_DAMAGE * (this.charPowerMult || 1)), 0);
                        opp.speed *= 0.3;
                        this.particles.emitCrashDebris(opp.getWorldPosition());
                        koCount++;
                    }
                }
                break;
            case 'earthquake':
                // 地震冲击：周围全部震翻
                this.hud.showMessage('💥 地震冲击!', 2);
                for (const opp of this.opponents.getOpponents()) {
                    if (opp.crashed || opp.finished) continue;
                    const dist = Math.abs(opp.distance - this.player.distance);
                    if (dist < CONFIG.ATTACK_RANGE * 3) {
                        opp.takeDamage(Math.floor(CONFIG.HEAVY_ATTACK_DAMAGE * 1.5 * (this.charPowerMult || 1)), 0);
                        opp.crash();
                        this.particles.emitCrashDebris(opp.getWorldPosition());
                        this.particles.emitSparks(opp.getWorldPosition());
                        koCount++;
                    }
                }
                break;
            case 'healingWind':
                // 治愈之风：回满血+短暂无敌
                this.player.health = CONFIG.MAX_HEALTH;
                this.player.shieldTimer = CONFIG.ULTIMATE_DURATION;
                this.hud.showMessage('🌿 治愈之风!', 2);
                break;
            case 'shadowClone':
                // 分身突袭：攻击所有对手
                this.hud.showMessage('🔮 分身突袭!', 2);
                for (const opp of this.opponents.getOpponents()) {
                    if (opp.crashed || opp.finished) continue;
                    opp.takeDamage(Math.floor(CONFIG.HEAVY_ATTACK_DAMAGE * (this.charPowerMult || 1)), 0);
                    opp.speed *= 0.4;
                    this.particles.emitSparks(opp.getWorldPosition());
                    koCount++;
                }
                break;
        }

        // 大招击倒成就
        if (koCount >= 2) {
            const unlocks = this.save.checkAchievement('ultKO', koCount);
            this._showAchievementPopups(unlocks);
        }
    }

    // ===== 空中特技 =====
    _updateAirTrick(dt) {
        if (!this.isAirborne) {
            this.airTrickDone = false;
            return;
        }
        if (this.airTrickDone) return;
        // 空中按Q/E触发特技
        if (this.input.airTrickLeft || this.input.airTrickRight) {
            this.airTrickDone = true;
            this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + CONFIG.AIR_TRICK_ENERGY);
            this.hud.showMessage('🚀 空中特技! +能量', 1);
            this.cameraShake = 0.3;
            // 成就
            const unlocks = this.save.checkAchievement('airTrick', true);
            this._showAchievementPopups(unlocks);
        }
    }

    // ===== 成就实时检测 =====
    _checkAchievements() {
        // 连击成就
        if (this.combat.comboCount >= 5) {
            const u1 = this.save.checkAchievement('combo5', this.combat.comboCount);
            this._showAchievementPopups(u1);
        }
        if (this.combat.comboCount >= 10) {
            const u2 = this.save.checkAchievement('combo10', this.combat.comboCount);
            this._showAchievementPopups(u2);
        }
        // 速度成就
        if (this.player.speed >= CONFIG.MAX_SPEED * 1.4) {
            const u3 = this.save.checkAchievement('maxSpeed', true);
            this._showAchievementPopups(u3);
        }
        // 道具收集成就
        if (this.usedItemTypes.size >= 4) {
            const u4 = this.save.checkAchievement('allItems', true);
            this._showAchievementPopups(u4);
        }
        // 更新统计
        this.save.updateStats('maxCombo', this.combat.comboCount);
        this.save.updateStats('maxSpeed', this.player.speed);
    }

    _showAchievementPopups(unlocks) {
        if (!unlocks || unlocks.length === 0) return;
        this.audio.playAchievement();
        for (const ach of unlocks) {
            this.raceAchievements.push(ach);
            if (this._achPopup) {
                this._achPopup.textContent = `🏆 ${ach.icon} ${ach.name}`;
                this._achPopup.style.display = 'block';
                this._achPopup.style.animation = 'none';
                void this._achPopup.offsetWidth;
                this._achPopup.style.animation = 'achPop 0.5s cubic-bezier(0.175,0.885,0.32,1.275)';
                setTimeout(() => { if (this._achPopup) this._achPopup.style.display = 'none'; }, 3000);
            }
        }
    }

    // ===== 路面危险区域检测 =====
    _checkHazards(dt) {
        if (this.player.crashed) return;
        const dist = this.player.distance;
        const lat = this.player.lateralOffset;

        // 加速带（冷却防止每帧触发）
        if (this.boostPadCooldown > 0) {
            this.boostPadCooldown -= dt;
        }
        if (this.hazards.checkBoostPad(dist) && this.boostPadCooldown <= 0) {
            this.player.speed = Math.min(this.player.speed * 1.3, CONFIG.MAX_SPEED * 1.4);
            this.audio.playBoost();
            this.boostPadCooldown = 1.0; // 1秒冷却
        }

        // 跳台
        if (this.hazards.checkRamp(dist) && !this.isAirborne) {
            this.isAirborne = true;
            this.airborneTimer = 1.2; // 空中时间
            this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + 15);
            this.hud.showMessage('🚀 飞跃！', 1);
        }

        // 空中状态
        if (this.isAirborne) {
            this.airborneTimer -= dt;
            if (this.airborneTimer <= 0) {
                this.isAirborne = false;
                // 落地特效
                this.particles.emitCrashDebris(this.player.getWorldPosition());
                this.cameraShake = 0.5;
            }
        }

        // 水坑（减速+打滑）
        if (this.hazards.checkPuddle(dist, lat) && !this.isAirborne) {
            this.player.speed *= Math.pow(0.15, dt); // 帧率无关：约每秒减至15%
            // 随机打滑偏移
            if (Math.random() < dt * 3) {
                this.player.lateralOffset += (Math.random() - 0.5) * 0.15;
                this.player.lateralOffset = THREE.MathUtils.clamp(this.player.lateralOffset, -1, 1);
            }
        }

        // 滚石
        if (this.hazards.checkRock(dist, lat) && !this.isAirborne) {
            if (this.player.shieldTimer <= 0) {
                this.player.crash();
                this.particles.emitCrashDebris(this.player.getWorldPosition());
                this.audio.playCrash();
                this.hud.showMessage('🪨 撞到滚石！', 2);
            }
        }

        // 磁铁效果：扩大拾取范围
        const hasMagnet = this.player.magnetTimer > 0;
        const magnetLats = hasMagnet ? [-0.8, -0.4, 0, 0.4, 0.8] : [lat];

        // 血包
        for (const ml of magnetLats) {
            if (this.hazards.checkHealthPack(dist, ml)) {
                this.player.health = Math.min(CONFIG.MAX_HEALTH, this.player.health + 30);
                this.particles.emitPickup(this.player.getWorldPosition());
                this.audio.playPickup();
                this.hud.showMessage('❤️ +30 HP', 1);
                break;
            }
        }

        // 能量球
        for (const ml of magnetLats) {
            if (this.hazards.checkEnergyOrb(dist, ml)) {
                this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + 25);
                this.particles.emitPickup(this.player.getWorldPosition());
                this.audio.playPickup();
                break;
            }
        }
    }

    // ===== 动态事件效果 =====
    _applyEvents(dt) {
        const event = this.events.getActiveEvent();

        // 事件开始提示
        if (event && event.id !== this.lastEventId) {
            this.lastEventId = event.id;
            this.hud.showMessage(`${event.name}\n${event.desc}`, 3);
        }
        if (!event) {
            if (this.lastEventId) {
                this.hud.showMessage('事件结束', 1);
                // 恢复雾效（与road._createSky一致）
                if (this.scene.fog) {
                    this.scene.fog.near = 80;
                    this.scene.fog.far = 400;
                }
            }
            this.lastEventId = null;
            return;
        }

        switch (event.id) {
            case 'frenzy':
                // 全员额外加速
                this.player.speed = Math.min(this.player.speed + 5 * dt, CONFIG.MAX_SPEED * 1.8);
                for (const opp of this.opponents.getOpponents()) {
                    if (!opp.crashed) opp.speed = Math.min(opp.speed + 5 * dt, CONFIG.MAX_SPEED * 1.5);
                }
                break;
            case 'storm':
                // 缩短雾效距离 + 随机打滑
                if (this.scene.fog) {
                    this.scene.fog.near = 20;
                    this.scene.fog.far = 100;
                }
                if (Math.random() < dt * 1.2 && !this.player.crashed) {
                    this.player.lateralOffset += (Math.random() - 0.5) * 0.1;
                    this.player.lateralOffset = THREE.MathUtils.clamp(this.player.lateralOffset, -1, 1);
                }
                break;
            case 'energyRain':
                // 所有人能量快速恢复
                this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + 10 * dt);
                break;
        }
    }

    _updateCamera(dt) {
        if (!this.road || !this.player) return;
        const pos = this.road.getPointAt(this.player.distance);
        const tangent = this.road.getTangentAt(this.player.distance);
        const normal = this.road.getNormalAt(this.player.distance);

        if (!pos || !tangent) return;

        const lateralPos = this.player.lateralOffset * (CONFIG.ROAD_WIDTH / 2 - 1);

        // 获取前方路面实际位置，用于判断坡度
        const aheadPos = this.road.getPointAt(this.player.distance + 10);
        const slope = aheadPos ? (aheadPos.y - pos.y) : 0;
        // 下坡时额外抬高摄像机，上坡时保持正常
        const slopeBoost = slope < 0 ? Math.abs(slope) * 1.5 : 0;

        // 空中额外抬高
        const airBoost = this.isAirborne ? 2.0 + this.airborneTimer * 1.5 : 0;

        // 目标摄像机位置（第三人称后方）
        const targetCamPos = new THREE.Vector3(
            pos.x - tangent.x * CONFIG.CAMERA_DISTANCE + normal.x * lateralPos,
            pos.y + CONFIG.CAMERA_HEIGHT + slopeBoost + airBoost,
            pos.z - tangent.z * CONFIG.CAMERA_DISTANCE + normal.z * lateralPos
        );

        // 平滑跟随
        const lerpFactor = 1 - Math.pow(0.01, dt);
        this.camera.position.lerp(targetCamPos, lerpFactor);

        // 看向前方实际路面位置
        const lookAheadY = aheadPos ? aheadPos.y + 1.5 : pos.y + 1.5;
        const lookTarget = new THREE.Vector3(
            pos.x + tangent.x * CONFIG.CAMERA_LOOK_AHEAD + normal.x * lateralPos,
            lookAheadY,
            pos.z + tangent.z * CONFIG.CAMERA_LOOK_AHEAD + normal.z * lateralPos
        );
        this.camera.lookAt(lookTarget);

        // 摄像机震动
        if (this.cameraShake > 0) {
            const intensity = this.cameraShake * 0.3;
            this.camera.position.x += (Math.random() - 0.5) * intensity;
            this.camera.position.y += (Math.random() - 0.5) * intensity * 0.5;
            this.cameraShake *= 0.85;
            if (this.cameraShake < 0.01) this.cameraShake = 0;
        }

        // 速度感：FOV变化
        const speedRatio = this.player.speed / CONFIG.MAX_SPEED;
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 65 + speedRatio * 15, lerpFactor);
        this.camera.updateProjectionMatrix();
    }

    _handleCombatFeedback() {
        // 玩家被击中：红色闪屏 + 强震动 + 音效
        if (this.combat.playerHit) {
            this.wasHitThisRace = true;
            this.cameraShake = 1.0;
            this.audio.playPunch();
            this.particles.emitSparks(this.player.getWorldPosition());
            if (this.hitFlashEl) {
                this.hitFlashEl.style.opacity = '1';
                setTimeout(() => { this.hitFlashEl.style.opacity = '0'; }, 150);
            }
            this.hud.showHitEffect('受击!');
        }
        // 玩家命中对手：黄色闪屏 + 轻震动 + 音效 + 能量奖励（连击加成）
        if (this.combat.playerDealtHit) {
            this.cameraShake = 0.4 + this.combat.comboCount * 0.1;
            this.audio.playPunch();
            const comboEnergyBonus = (CONFIG.ENERGY_GAIN_ATTACK + this.combat.comboCount * 5) * (this.charEnergyMult || 1);
            this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                this.player.energy + comboEnergyBonus);
            // 找到被击中的对手位置发射火花
            for (const opp of this.opponents.getOpponents()) {
                if (Math.abs(opp.distance - this.player.distance) < CONFIG.ATTACK_RANGE) {
                    this.particles.emitSparks(opp.getWorldPosition());
                    break;
                }
            }
            if (this.dealFlashEl) {
                this.dealFlashEl.style.opacity = '1';
                setTimeout(() => { this.dealFlashEl.style.opacity = '0'; }, 100);
            }
            this.hud.showHitEffect(`-${CONFIG.ATTACK_DAMAGE}`);
        }
    }

    _updateRanking() {
        // 计算排名
        const allRacers = [
            { name: '玩家', distance: this.player.distance, isPlayer: true },
            ...this.opponents.getOpponents().map(o => ({
                name: o.ai.name,
                distance: o.distance,
                isPlayer: false
            }))
        ];
        allRacers.sort((a, b) => b.distance - a.distance);

        this.player.rank = allRacers.findIndex(r => r.isPlayer) + 1;

        // 检测对手到达终点
        for (const opp of this.opponents.getOpponents()) {
            if (opp.finished && !opp.finishRecorded) {
                opp.finishRecorded = true;
                this.finishOrder.push({ name: opp.ai.name, time: this.raceTime });
            }
        }
    }

    _checkFinish() {
        if (this.player.distance >= CONFIG.RACE_DISTANCE && !this.player.finished) {
            this.player.finished = true;
            this.player.finishTime = this.raceTime;
            this.finishOrder.push({ name: '玩家', time: this.raceTime, isPlayer: true });
            const finishRank = this.finishOrder.length;
            this.state = 'finished';

            // 完赛烟花
            const pos = this.player.getWorldPosition();
            this.particles.emitFireworks(pos);
            this._fireworkTimer = 0;

            setTimeout(() => this._showResults(), 1500);
            this.hud.showMessage(`🏁 完赛！第 ${finishRank} 名！`, 3);
        }

    }

    _updateHUD(dt) {
        if (!this.hud) return;

        this.hud.update(dt, {
            speed: this.player.speed,
            maxSpeed: CONFIG.MAX_SPEED,
            health: this.player.health,
            maxHealth: CONFIG.MAX_HEALTH,
            rank: this.player.rank || 1,
            distance: this.player.distance,
            raceDistance: CONFIG.RACE_DISTANCE,
            energy: this.player.energy,
            maxEnergy: CONFIG.MAX_ENERGY,
            isDrafting: this.player.isDrafting,
            shieldTimer: this.player.shieldTimer,
            magnetTimer: this.player.magnetTimer,
        });

        // 小地图
        this.hud.updateMinimap(
            this.player.distance,
            this.player.lateralOffset,
            this.opponents.getOpponents(),
            CONFIG.RACE_DISTANCE,
            this.road.getCurveLength()
        );

        // 连击显示
        this.hud.updateCombo(this.combat.comboCount, this.combat.comboTimer);

        // 事件横幅
        this.hud.updateEvent(this.events.getActiveEvent(), this.events.getRemainingTime());

        // 蓄力条
        this.hud.updateCharge(this.chargeTimer / CONFIG.HEAVY_ATTACK_CHARGE);

        // 显示战斗打击效果
        const effects = this.combat.getHitEffects();
        if (effects.length > 0) {
            this.hud.showHitEffect(effects[effects.length - 1].text);
        }

        // 速度线效果
        if (this.speedLinesEl) {
            const speedRatio = this.player.speed / CONFIG.MAX_SPEED;
            if (speedRatio > 0.7) {
                const intensity = (speedRatio - 0.7) / 0.3;
                this.speedLinesEl.style.opacity = String(intensity * 0.6);
            } else {
                this.speedLinesEl.style.opacity = '0';
            }
        }

        // 背景色跟随已渐变的雾色
        if (this.scene.fog) {
            this.renderer.setClearColor(this.scene.fog.color);
        }
    }

    _showResults() {
        this.hud.hide();
        this.audio.stopBGM();
        if (this.speedLinesEl) this.speedLinesEl.style.opacity = '0';
        // 隐藏HUD新元素
        if (this._ultEl) this._ultEl.style.display = 'none';
        if (this._driftEl) this._driftEl.style.display = 'none';
        if (this._achPopup) this._achPopup.style.display = 'none';

        const resultScreen = document.getElementById('result-screen');
        resultScreen.style.display = 'flex';

        // 构建完整排行榜
        const finished = [...this.finishOrder];
        const finishedNames = new Set(finished.map(r => r.name));
        const unfinished = [];
        for (const opp of this.opponents.getOpponents()) {
            if (!finishedNames.has(opp.ai.name)) {
                unfinished.push({ name: opp.ai.name, distance: opp.distance, isPlayer: false });
            }
        }
        if (!finishedNames.has('玩家')) {
            unfinished.push({ name: '玩家', distance: this.player.distance, isPlayer: true });
        }
        unfinished.sort((a, b) => b.distance - a.distance);
        const fullRanking = [
            ...finished.map(r => ({ ...r, status: `${r.time.toFixed(1)}s` })),
            ...unfinished.map(r => ({ ...r, status: `${Math.floor(r.distance / CONFIG.RACE_DISTANCE * 100)}%` }))
        ];

        const rank = fullRanking.findIndex(r => r.isPlayer) + 1;
        const prize = CONFIG.PRIZE_MONEY[Math.min(rank - 1, CONFIG.PRIZE_MONEY.length - 1)];

        // 保存比赛结果
        const charId = this.selectedChar ? this.selectedChar.id : 'speed';
        this.save.recordRace(rank, this.raceTime, charId);
        this.save.addCoins(prize);

        // 赛后成就检查
        if (rank === 1) {
            const u1 = this.save.checkAchievement('winFirst', true);
            this._showAchievementPopups(u1);
            const u2 = this.save.checkAchievement('win3', true);
            this._showAchievementPopups(u2);
        }
        if (!this.wasHitThisRace && this.player.finished) {
            const u3 = this.save.checkAchievement('noHit', true);
            this._showAchievementPopups(u3);
        }

        // 根据胜场解锁角色: 1胜=power, 3胜=balance, 5胜=tech
        const wins = this.save.data.totalWins;
        if (wins >= 1) this.save.unlockChar('power');
        if (wins >= 3) this.save.unlockChar('balance');
        if (wins >= 5) this.save.unlockChar('tech');

        document.getElementById('result-rank').textContent = `第 ${rank} 名`;
        document.getElementById('result-time').textContent = `用时: ${this.raceTime.toFixed(1)} 秒`;
        document.getElementById('result-prize').textContent = `奖金: $${prize}`;

        // 显示本局解锁成就
        const achEl = document.getElementById('result-achievements');
        if (achEl) {
            if (this.raceAchievements.length > 0) {
                achEl.textContent = '🏆 ' + this.raceAchievements.map(a => `${a.icon} ${a.name}`).join(' | ');
            } else {
                achEl.textContent = '';
            }
        }
        const coinsEl = document.getElementById('result-coins');
        if (coinsEl) {
            coinsEl.textContent = `💰 总金币: $${this.save.data.coins}`;
        }

        // 排行榜
        const leaderboard = document.getElementById('leaderboard');
        leaderboard.innerHTML = '';
        fullRanking.forEach((r, i) => {
            const div = document.createElement('div');
            div.className = 'leaderboard-entry' + (r.isPlayer ? ' player-entry' : '');
            div.textContent = `${i + 1}. ${r.name} - ${r.status}`;
            leaderboard.appendChild(div);
        });

        // 再来一局按钮
        const restartBtn = document.getElementById('restart-btn');
        const handler = () => {
            restartBtn.removeEventListener('click', handler);
            this.state = 'menu';
            this._showMenu();
        };
        restartBtn.addEventListener('click', handler);
    }
}

// 启动游戏
window.addEventListener('DOMContentLoaded', () => {
    new Game();
});
