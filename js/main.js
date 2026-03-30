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
        this.state = 'menu'; // menu, charSelect, modeSelect, countdown, racing, finished
        this.clock = new THREE.Clock();
        this.input = new InputManager();
        this.audio = new AudioSystem();
        this.save = new SaveSystem();
        this.finishOrder = [];
        this.selectedChar = null;
        this.selectedMode = 'standard'; // standard 或 quick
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
        // 攻击释放时是否在空中（用于下劈判定）
        this._attackReleasedAirborne = false;

        // 待清理的setTimeout ID列表
        this._pendingTimeouts = [];

        this._initRenderer();
        this._initCamera();
        this._showMenu();
    }

    // 统一管理setTimeout，自动追踪并在状态切换时清理
    _addTimeout(callback, delay) {
        const id = setTimeout(callback, delay);
        this._pendingTimeouts.push(id);
        return id;
    }

    _clearAllTimeouts() {
        for (const id of this._pendingTimeouts) {
            clearTimeout(id);
        }
        this._pendingTimeouts = [];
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
        // 清理所有待执行的setTimeout（从比赛返回时）
        this._clearAllTimeouts();
        document.getElementById('menu-screen').style.display = 'flex';
        document.getElementById('result-screen').style.display = 'none';
        document.getElementById('char-select').style.display = 'none';
        document.getElementById('achievements-screen').style.display = 'none';
        document.getElementById('tutorial-overlay').style.display = 'none';
        document.getElementById('mode-select').style.display = 'none';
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
            if (!this.save.hasSeenTutorial()) {
                this._showTutorial();
            } else {
                this._showCharSelect();
            }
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
                if (!this.save.hasSeenTutorial()) {
                    this._showTutorial();
                } else {
                    this._showCharSelect();
                }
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

    // ===== 新手教程界面 =====
    _showTutorial() {
        document.getElementById('menu-screen').style.display = 'none';
        document.getElementById('tutorial-overlay').style.display = 'flex';

        const startBtn = document.getElementById('tutorial-start-btn');
        const handler = () => {
            startBtn.removeEventListener('click', handler);
            this.save.markTutorialSeen();
            document.getElementById('tutorial-overlay').style.display = 'none';
            this._showCharSelect();
        };
        startBtn.addEventListener('click', handler);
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
            this._showModeSelect();
        };
        const cleanup = () => {
            backBtn.removeEventListener('click', onBack);
            confirmBtn.removeEventListener('click', onConfirm);
        };
        backBtn.addEventListener('click', onBack);
        confirmBtn.addEventListener('click', onConfirm);
    }

    // ===== 模式选择界面 =====
    _showModeSelect() {
        document.getElementById('mode-select').style.display = 'flex';
        this.selectedMode = 'standard'; // 默认标准模式

        const standardCard = document.getElementById('mode-standard');
        const quickCard = document.getElementById('mode-quick');
        const backBtn = document.getElementById('mode-back-btn');
        const confirmBtn = document.getElementById('mode-confirm-btn');

        // 高亮默认选项
        standardCard.classList.add('selected');
        quickCard.classList.remove('selected');

        const selectMode = (mode) => {
            this.selectedMode = mode;
            standardCard.classList.toggle('selected', mode === 'standard');
            quickCard.classList.toggle('selected', mode === 'quick');
        };

        const cleanup = () => {
            standardCard.onclick = null;
            quickCard.onclick = null;
            backBtn.onclick = null;
            confirmBtn.onclick = null;
        };

        standardCard.onclick = () => selectMode('standard');
        quickCard.onclick = () => selectMode('quick');

        backBtn.onclick = () => {
            cleanup();
            document.getElementById('mode-select').style.display = 'none';
            this._showCharSelect();
        };

        confirmBtn.onclick = () => {
            cleanup();
            document.getElementById('mode-select').style.display = 'none';
            this._startRace();
        };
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
        // 清理旧道路共享缓存
        Road.clearSharedCache();
        this.road = new Road(this.scene);
        this.player = new Bicycle(this.scene, char.color, true);
        this.player.distance = 5;
        this.player.lateralOffset = 0;

        // 应用角色属性修正
        this.charSpeedMult = 0.9 + char.stats.speed * 0.04;   // 0.98 ~ 1.1
        this.charPowerMult = 0.8 + char.stats.power * 0.08;   // 0.96 ~ 1.2
        // 防御属性收益提升：0.94~0.98 → 0.88~0.96，并提供受伤后无敌帧
        this.charDefenseMult = 1.1 - char.stats.defense * 0.06; // 0.88 ~ 0.96
        this.charEnergyMult = 0.8 + char.stats.energy * 0.08; // 0.96 ~ 1.12
        // 防御角色额外无敌帧：每点防御+0.1秒，最多0.4秒
        this.charInvincibleTime = char.stats.defense * 0.1; // 0.2s ~ 0.4s

        // 应用模式设置
        const isQuickMode = this.selectedMode === 'quick';
        this.currentRaceDistance = isQuickMode
            ? Math.floor(CONFIG.RACE_DISTANCE * CONFIG.QUICK_RACE_MULT)
            : CONFIG.RACE_DISTANCE;
        this.currentPrizeMult = isQuickMode ? CONFIG.QUICK_PRIZE_MULT : 1.0;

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
        this.slowMotionTimer = 0; // 战斗慢动作计时器
        this.slowMotionScale = 0.3; // 慢动作倍率（越小越慢）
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
        this._attackReleasedAirborne = false;
        this.perfectStartReady = false;
        this._longDriftTriggered = false; // 长漂移成就触发标记
        this._longDrift5Triggered = false; // 长漂移5秒成就触发标记
        this.save.resetItemsUsed();

        // 音频
        this.audio.resume();
        this.audio.startWind();

        // 初始位置
        this.player.update(0.016, this.road, this.camera);
        this.opponents.update(0.016, this.player.distance, this.player.lateralOffset, this.player.speed, 1, this.camera, this.currentRaceDistance);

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

        // 慢动作效果处理
        let effectiveDt = this.clock.getDelta();
        if (this.slowMotionTimer > 0) {
            this.slowMotionTimer -= effectiveDt;
            effectiveDt = effectiveDt * this.slowMotionScale;
        }
        effectiveDt = Math.min(effectiveDt, 0.05);
        const dt = effectiveDt;
        this.raceTime += dt;

        if (this.state === 'racing') {
            this._updateAirTrick(dt);
            this._updateHeavyAttack(dt);
            this._updateDrift(dt);
            this._updateUltimate(dt);
            this._updatePlayer(dt);
            this._updateDrafting(dt);

            // 计算当前排名（用于AI橡皮筋分层）
            const playerRank = this._getCurrentPlayerRank();

            this.opponents.update(dt, this.player.distance, this.player.lateralOffset, this.player.speed, playerRank, this.camera, this.currentRaceDistance);
            this.combat.update(dt, this.player, this.opponents.getOpponents());
            this._handleCombatFeedback();
            this.traffic.update(dt, this.player.distance);
            this._checkTrafficCollision();
            this.items.update(dt, this.player.distance, this.player.lateralOffset, this.player, this.opponents.getOpponents());
            this._checkItemPickup();
            this._checkTrapCollision();
            this.hazards.update(dt);
            this._checkHazards(dt);
            this.events.update(dt, this.player.distance, playerRank);
            this._applyEvents(dt);
            this._updateRanking();
            this._checkFinish();
            this._checkAchievements();
        } else if (this.state === 'finished') {
            const playerRank = this._getCurrentPlayerRank();
            this.opponents.update(dt, this.player.distance, this.player.lateralOffset, this.player.speed, playerRank, this.camera, this.currentRaceDistance);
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

        // 输入状态每帧清理
        this.input.endFrame();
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

        // 无敌帧倒计时
        if (this.player.invincibleTimer > 0) {
            this.player.invincibleTimer -= dt;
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
                this.input.consumeAttackKeys(); // 消费按键
            }
            if (this.input.attackRight) {
                this.player.startAttack(1);
                this.input.consumeAttackKeys(); // 消费按键
            }
        }

        this.player.update(dt, this.road, this.camera);
    }

    _checkTrafficCollision() {
        if (this.player.crashed) return;
        if (this.isAirborne) return; // 空中免疫
        if (this.player.shieldTimer > 0) return; // 护盾保护
        if (this.player.invincibleTimer > 0) return; // 无敌帧保护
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

        const magnetActive = this.player.magnetTimer > 0;

        // 检查道具雨掉落的道具
        const droppedItem = this.items.checkItemDropPickup(this.player.distance, this.player.lateralOffset);
        if (droppedItem) {
            this.player.heldItem = droppedItem;
            this.hud.updateItem(droppedItem);
            this.particles.emitPickup(this.player.getWorldPosition());
            this.audio.playPickup();
            this.hud.showMessage(`📦 ${droppedItem.emoji} 获得 ${droppedItem.name}！按F使用`, 1.5);
            return;
        }

        // 检查普通道具箱
        const item = this.items.checkPickup(this.player.distance, this.player.lateralOffset, magnetActive);
        if (item) {
            this.player.heldItem = item;
            this.hud.updateItem(item);
            this.particles.emitPickup(this.player.getWorldPosition());
            this.audio.playPickup();

            // 闪电道具冷却提示
            if (item.id === 'lightning') {
                this.hud.showMessage(`${item.emoji} 获得 ${item.name}！按F使用（近期已使用会进入冷却）`, 2);
            } else {
                this.hud.showMessage(`${item.emoji} 获得 ${item.name}！按F使用`, 1.5);
            }
        }
    }

    _checkTrapCollision() {
        // 玩家踩陷阱
        if (!this.player.crashed && !this.isAirborne && this.player.shieldTimer <= 0 && this.player.invincibleTimer <= 0) {
            if (this.items.checkTrapHit(this.player.distance, this.player.lateralOffset)) {
                this.player.crash();
                this.particles.emitCrashDebris(this.player.getWorldPosition());
                this.audio.playCrash();
                this.hud.showMessage('🍌 踩到香蕉皮！', 2);
            }
        }

        // 玩家经过油污区域
        if (!this.player.crashed && this.items.checkOilSpillHit(this.player.distance, this.player.lateralOffset)) {
            if (this.player.slowTimer <= 0) {
                this.player.slowTimer = 0.5; // 0.5秒减速buff（叠加）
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
            // AI经过油污区域
            if (this.items.checkOilSpillHit(opp.distance, opp.lateralOffset)) {
                if (opp.slowTimer <= 0) {
                    opp.slowTimer = 0.5;
                }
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
                this.player.shieldTimer = 3;
                this.hud.showMessage('🛡️ 护盾启动！3秒', 1.5);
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
                // 触发闪电冷却
                this.items.triggerLightningCooldown();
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
                // 油瓶：在身后留下减速区域
                this.items.createOilSpill(this.player.distance - 5, this.player.lateralOffset);
                this.hud.showMessage('🛢️ 油瓶洒落！', 1);
                break;
            case 'spring': {
                // 弹簧：弹飞身边的对手 - 增强版
                this.audio.playCrash();
                this.cameraShake = 1.0;

                // 创建冲击波视觉效果
                if (this.particles && this.particles.emitShockwave) {
                    this.particles.emitShockwave(this.player.getWorldPosition(), 0xff8800);
                }

                let hitCount = 0;
                for (const opp of this.opponents.getOpponents()) {
                    if (opp.crashed || opp.finished) continue;
                    const dist = Math.abs(opp.distance - this.player.distance);
                    // 纵向距离检查 + 横向距离检查
                    const lateralDist = Math.abs(opp.lateralOffset - this.player.lateralOffset);
                    if (dist < CONFIG.SPRING_RANGE && lateralDist < 0.8) {
                        hitCount++;
                        // 强力击退：大幅减速 + 横向弹飞
                        opp.speed *= CONFIG.SPRING_SPEED_MULT;
                        opp.springStunTimer = CONFIG.SPRING_SLOW_DURATION; // 添加眩晕计时器

                        // 根据相对位置决定击退方向
                        const knockDir = Math.sign(opp.lateralOffset - this.player.lateralOffset) || (Math.random() > 0.5 ? 1 : -1);
                        opp.lateralOffset += knockDir * CONFIG.SPRING_KNOCKBACK_LATERAL * (0.8 + Math.random() * 0.4);
                        opp.lateralOffset = Math.max(-1.2, Math.min(1.2, opp.lateralOffset));

                        // 视觉效果
                        this.particles.emitCrashDebris(opp.getWorldPosition());
                        this.particles.emitSpark(opp.getWorldPosition(), 0xffaa00);

                        // 如果击退到路边，直接撞车
                        if (Math.abs(opp.lateralOffset) >= 1.0) {
                            opp.crash();
                        }
                    }
                }

                // 玩家自身也受到反作用力（小幅上升效果）
                this.player.springBounceTimer = 0.3;

                const msg = hitCount > 0 ? `🔩 弹簧弹射！击中${hitCount}人！` : '🔩 弹簧弹射！';
                this.hud.showMessage(msg, 1.5);
                break;
            }
            case 'magnet':
                // 磁铁：自动吸取前方能量球和血包
                this.player.magnetTimer = CONFIG.ITEM_MAGNET_DURATION;
                this.hud.showMessage(`🧲 磁铁吸附! ${CONFIG.ITEM_MAGNET_DURATION}秒`, 1.5);
                break;
        }
    }

    // ===== 蓄力重击系统 =====
    _updateHeavyAttack(dt) {
        if (this.player.crashed) {
            this.chargeTimer = 0;
            return;
        }

        const chargingL = this.input.chargingLeft;
        const chargingR = this.input.chargingRight;

        if (chargingL || chargingR) {
            // 在蓄力开始的第一帧捕获空中状态（用于下劈判定）
            if (this.chargeTimer <= dt) {
                this._attackReleasedAirborne = this.isAirborne;
            }
            this.chargeSide = chargingL ? -1 : 1;
            this.chargeTimer += dt;
            // 蓄力开始时：消费掉 justPressed，防止蓄力结束后误触普攻
            // 只在蓄力刚开始的第一帧检查并消费
            if (this.chargeTimer <= dt * 2) {
                // 消费攻击键的 justPressed 状态
                this.input.consumeJustPressed('KeyQ');
                this.input.consumeJustPressed('KeyJ');
                this.input.consumeJustPressed('KeyE');
                this.input.consumeJustPressed('KeyK');
            }
            // 蓄力视觉反馈：摄像机轻微震动
            if (this.chargeTimer > 0.3) {
                this.cameraShake = Math.min(this.chargeTimer * 0.15, 0.3);
            }
        } else if (this.chargeTimer > 0) {
            // 松开按键：根据蓄力时长决定攻击类型
            if (this.chargeTimer >= CONFIG.HEAVY_ATTACK_CHARGE) {
                this._releaseHeavyAttack(this.chargeSide, this._attackReleasedAirborne);
            } else {
                // 短按：触发普通攻击
                this.player.startAttack(this.chargeSide);
            }
            this.chargeTimer = 0;
        }
    }

    _releaseHeavyAttack(side, isAirborne = false) {
        this.audio.playCrash(); // 重击音效
        this.cameraShake = isAirborne ? 2.0 : 1.5; // 空中下劈更强震动
        const isDiveAttack = isAirborne && this.chargeTimer > CONFIG.HEAVY_ATTACK_CHARGE;
        this.hud.showMessage(isDiveAttack ? '💥 空中下劈！' : '💥 重击！', 1);
        // 强制触发攻击动画（绕过冷却）
        this.player.attackCooldown = 0;
        this.player.isAttacking = false;
        this.player.startAttack(side);

        let heavyRange = CONFIG.ATTACK_RANGE * 1.5;
        if (this.selectedChar && this.selectedChar.passive === 'heavyRange') heavyRange *= 2;
        if (isAirborne) heavyRange *= 1.3; // 空中攻击范围增加30%

        for (const opp of this.opponents.getOpponents()) {
            if (opp.crashed || opp.finished) continue;
            const distAlong = Math.abs(opp.distance - this.player.distance);
            if (distAlong > heavyRange) continue;

            const lateralDiff = opp.lateralOffset - this.player.lateralOffset;
            if (side > 0 && lateralDiff < 0) continue;
            if (side < 0 && lateralDiff > 0) continue;
            if (Math.abs(lateralDiff) > 0.5 || Math.abs(lateralDiff) < 0.02) continue;

            // 重击命中！空中下劈伤害+50%
            let heavyDmg = Math.floor(CONFIG.HEAVY_ATTACK_DAMAGE * (this.charPowerMult || 1));
            if (isDiveAttack) heavyDmg = Math.floor(heavyDmg * 1.5);
            opp.takeDamage(heavyDmg, side);
            opp.lateralOffset += side * CONFIG.HEAVY_ATTACK_KNOCKBACK;
            if (isDiveAttack) {
                opp.lateralOffset += side * CONFIG.HEAVY_ATTACK_KNOCKBACK * 0.5; // 下劈额外击退
                opp.speed *= 0.5;
                this.particles.emitCrashDebris(opp.getWorldPosition());
                this.particles.emitSparks(opp.getWorldPosition());
                this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                    this.player.energy + CONFIG.ENERGY_GAIN_ATTACK * 2);
            } else {
                this.particles.emitSparks(opp.getWorldPosition());
                this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                    this.player.energy + CONFIG.ENERGY_GAIN_ATTACK);
            }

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
                    // 累计漂移次数
                    this.save.updateStats('totalDrift', 1);
                }
                this.driftTimer = 0;
                if (this._driftEl) this._driftEl.style.display = 'none';
            } else {
                this.driftTimer += dt;
                // 漂移中减速更少
                this.player.speed -= CONFIG.FRICTION * 0.3 * dt;
                if (this._driftEl) this._driftEl.style.display = 'block';
                // 成就检测：长漂移（3秒和5秒），每局比赛只触发一次
                if (this.driftTimer >= 3 && !this._longDriftTriggered) {
                    this._longDriftTriggered = true;
                    const unlocks = this.save.checkAchievement('longDrift', true);
                    this._showAchievementPopups(unlocks);
                }
                if (this.driftTimer >= 5 && !this._longDrift5Triggered) {
                    this._longDrift5Triggered = true;
                    const unlocks = this.save.checkAchievement('longDrift5', this.driftTimer);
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

            // 治愈之风：每帧持续治疗
            if (this.healingWindActive && this.healingWindTimer > 0) {
                this.healingWindTimer -= dt;
                // 每帧治疗
                this.player.health = Math.min(CONFIG.MAX_HEALTH,
                    this.player.health + this.player.healPerSecond * dt);
                // 治愈结束提示
                if (this.healingWindTimer <= 0) {
                    this.healingWindActive = false;
                    this.hud.showMessage('🌿 治疗结束', 1);
                }
            }

            if (this.ultimateTimer <= 0) {
                this.ultimateActive = false;
                this.healingWindActive = false;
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
        this.player.energy -= CONFIG.ULTIMATE_COST; // 消耗80%保留20%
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
                // 治愈之风：持续治疗（替代原来的瞬发满血）
                // 持续2.5秒治疗，留1秒给护盾，期间速度降低20%给对手反击窗口
                this.healingWindActive = true;
                this.healingWindTimer = CONFIG.ULTIMATE_DURATION - 1; // 2.5秒治疗
                this.player.healPerSecond = CONFIG.MAX_HEALTH / this.healingWindTimer; // 每秒治疗量
                this.player.speed *= 0.8; // 减速20%
                this.player.shieldTimer = 2.0; // 只有2秒护盾（而非3.5秒）
                this.hud.showMessage('🌿 治愈之风! 持续治疗中...', 2);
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
    _updateAirTrick(_dt) {
        if (!this.isAirborne) {
            this.airTrickDone = false;
            return;
        }
        if (this.airTrickDone) return;

        const trickLeft = this.input.airTrickLeft;
        const trickRight = this.input.airTrickRight;

        // 空中按Q/E触发特技
        if (trickLeft || trickRight) {
            this.input.consumeAirTrickKeys(); // 消费按键
            this.airTrickDone = true;
            const isCombo = trickLeft && trickRight; // 组合键=更多奖励

            if (isCombo) {
                // 组合特技：+40能量 + 短暂加速
                this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + 40);
                this.player.speed = Math.min(this.player.speed * 1.2, CONFIG.MAX_SPEED * 1.3);
                this.hud.showMessage('🚀🌟 组合特技! +40能量 加速!', 1.5);
                this.cameraShake = 0.5;
            } else {
                // 普通特技：+20能量
                this.player.energy = Math.min(CONFIG.MAX_ENERGY, this.player.energy + CONFIG.AIR_TRICK_ENERGY);
                this.hud.showMessage('🚀 空中特技! +能量', 1);
                this.cameraShake = 0.3;
            }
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
        if (this.combat.comboCount >= 20) {
            const u20 = this.save.checkAchievement('combo20', this.combat.comboCount);
            this._showAchievementPopups(u20);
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
        // 统计在比赛结束时统一更新（避免每帧写入localStorage）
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
                this._addTimeout(() => { if (this._achPopup) this._achPopup.style.display = 'none'; }, 3000);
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

        // 水坑（减速+打滑，帧率无关的计算）
        if (this.hazards.checkPuddle(dist, lat) && !this.isAirborne) {
            // 固定减速速率：每秒减少当前速度的15%，最低降至30%
            const minSpeed = CONFIG.MAX_SPEED * 0.3;
            const decayRate = 0.15; // 每秒衰减15%
            const targetSpeed = Math.max(this.player.speed * (1 - decayRate * dt), minSpeed);
            this.player.speed = THREE.MathUtils.lerp(this.player.speed, targetSpeed, 0.5);
            // 随机打滑偏移（帧率无关）
            if (Math.random() < 0.02) { // 每帧约2%概率
                this.player.lateralOffset += (Math.random() - 0.5) * 0.08;
                this.player.lateralOffset = THREE.MathUtils.clamp(this.player.lateralOffset, -1, 1);
            }
        }

        // 滚石
        if (this.hazards.checkRock(dist, lat) && !this.isAirborne) {
            if (this.player.shieldTimer <= 0 && this.player.invincibleTimer <= 0) {
                this.player.crash();
                this.particles.emitCrashDebris(this.player.getWorldPosition());
                this.audio.playCrash();
                this.hud.showMessage('🪨 撞到滚石！', 2);
            }
        }

        // 磁铁效果：扩大拾取范围（使用 CONFIG.ITEM_MAGNET_RANGE）
        const hasMagnet = this.player.magnetTimer > 0;
        // 动态生成磁铁覆盖的横向位置（基于配置值）
        let magnetLats = [lat];
        if (hasMagnet) {
            const range = CONFIG.ITEM_MAGNET_RANGE / 10; // 配置值为格数，转换为横向偏移量
            magnetLats = [];
            const steps = Math.ceil(range / 0.2);
            for (let i = -steps; i <= steps; i++) {
                magnetLats.push(i * 0.2);
            }
        }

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
            // 事件开始时触发一次效果
            this._onEventStart(event);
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
                for (const opp of this.opponents.getOpponents()) {
                    if (!opp.crashed) opp.energy = Math.min(CONFIG.MAX_ENERGY, opp.energy + 10 * dt);
                }
                break;
            case 'roadClear':
                // 路障清除：只在前2秒有效
                if (this._eventStartTime && (Date.now() - this._eventStartTime) < 2000) {
                    // 清除前方障碍物效果已在上方_eventStart处理
                }
                break;
            case 'shieldStorm':
                // 护盾风暴：每2秒给一次护盾
                if (!this._lastShieldStormTime || (Date.now() - this._lastShieldStormTime) > 2000) {
                    this.player.shieldTimer = Math.max(this.player.shieldTimer, 2);
                    for (const opp of this.opponents.getOpponents()) {
                        if (!opp.crashed) opp.shieldTimer = Math.max(opp.shieldTimer || 0, 2);
                    }
                    this._lastShieldStormTime = Date.now();
                }
                break;
            case 'itemRain':
                // 道具雨：持续在前方掉落额外道具
                if (Math.random() < dt * 0.5) { // 每秒约0.5次概率
                    const aheadDist = this.player.distance + 30 + Math.random() * 50;
                    const lateral = (Math.random() - 0.5) * 1.5;
                    this.items.dropRandomItemAhead(aheadDist, lateral);
                }
                break;
            case 'catchUp':
                // 追赶时刻：所有人小幅加速，落后者额外加速（不再惩罚前3名）
                this.player.speed = Math.min(this.player.speed + 3 * dt, CONFIG.MAX_SPEED * 1.4);
                for (const opp of this.opponents.getOpponents()) {
                    if (!opp.crashed) {
                        const oppRank = this._getOpponentRank(opp);
                        if (oppRank > 3) {
                            // 落后AI额外加速
                            opp.speed = Math.min(opp.speed + 6 * dt, CONFIG.MAX_SPEED * 1.5);
                        } else {
                            // 前3名AI小幅加速（缩小差距但不追平）
                            opp.speed = Math.min(opp.speed + 2 * dt, CONFIG.MAX_SPEED * 1.3);
                        }
                    }
                }
                break;
        }
    }

    _onEventStart(event) {
        this._eventStartTime = Date.now();
        switch (event.id) {
            case 'roadClear':
                // 路障清除：触发一次清除效果
                // 清除玩家前方的陷阱
                for (let i = this.items.droppedTraps.length - 1; i >= 0; i--) {
                    const trap = this.items.droppedTraps[i];
                    if (trap.distance > this.player.distance &&
                        trap.distance < this.player.distance + 100) {
                        this.scene.remove(trap.mesh);
                        this.items.droppedTraps.splice(i, 1);
                    }
                }
                // 清除油污
                for (let i = this.items.oilSpills.length - 1; i >= 0; i--) {
                    const spill = this.items.oilSpills[i];
                    if (spill.distance > this.player.distance &&
                        spill.distance < this.player.distance + 100) {
                        this.scene.remove(spill.mesh);
                        this.items.oilSpills.splice(i, 1);
                    }
                }
                this.hud.showMessage('🧹 前方障碍已清除！', 2);
                break;
        }
    }

    _getOpponentRank(opp) {
        const allRacers = [
            { distance: this.player.distance, isPlayer: true },
            ...this.opponents.getOpponents().map(o => ({ distance: o.distance, isPlayer: false, opp: o }))
        ];
        allRacers.sort((a, b) => b.distance - a.distance);
        const idx = allRacers.findIndex(r => !r.isPlayer && r.opp === opp);
        return idx + 1;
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
        // 玩家被击中：红色闪屏 + 强震动 + 音效 + 无敌帧 + 慢动作
        if (this.combat.playerHit) {
            this.wasHitThisRace = true;
            // 受伤后短暂无敌（防御属性加成）
            this.player.invincibleTimer = this.charInvincibleTime || 0.2;
            this.cameraShake = 1.0;
            this.audio.playPunch();
            this.particles.emitSparks(this.player.getWorldPosition());
            if (this.hitFlashEl) {
                this.hitFlashEl.style.opacity = '1';
                this._addTimeout(() => { if (this.hitFlashEl) this.hitFlashEl.style.opacity = '0'; }, 150);
            }
            this.hud.showHitEffect('受击!');
            // 慢动作效果：被击中时时间减慢
            this.slowMotionTimer = 0.12;
        }
        // 玩家命中对手：黄色闪屏 + 轻震动 + 音效 + 能量奖励（连击加成）
        if (this.combat.playerDealtHit) {
            this.cameraShake = 0.4 + this.combat.comboCount * 0.1;
            this.audio.playPunch();
            const comboEnergyBonus = (CONFIG.ENERGY_GAIN_ATTACK + this.combat.comboCount * 5) * (this.charEnergyMult || 1);
            this.player.energy = Math.min(CONFIG.MAX_ENERGY,
                this.player.energy + comboEnergyBonus);

            // 触发AI疲劳系统：被击中3次后进入疲劳状态
            for (const hitOpp of this.combat.getLastHitOpponents()) {
                this.opponents.onOpponentHit(hitOpp);
                this.particles.emitSparks(hitOpp.getWorldPosition());
            }

            if (this.dealFlashEl) {
                this.dealFlashEl.style.opacity = '1';
                this._addTimeout(() => { if (this.dealFlashEl) this.dealFlashEl.style.opacity = '0'; }, 100);
            }
            this.hud.showHitEffect(`-${CONFIG.ATTACK_DAMAGE}`);
            // 慢动作效果：命中时短暂减速
            this.slowMotionTimer = 0.08;
        }
    }

    // 获取当前玩家排名（不修改状态，用于AI橡皮筋计算）
    _getCurrentPlayerRank() {
        let rank = 1;
        for (const opp of this.opponents.getOpponents()) {
            if (opp.distance > this.player.distance) {
                rank++;
            }
        }
        return rank;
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
        if (this.player.distance >= this.currentRaceDistance && !this.player.finished) {
            this.player.finished = true;
            this.player.finishTime = this.raceTime;
            this.finishOrder.push({ name: '玩家', time: this.raceTime, isPlayer: true });
            const finishRank = this.finishOrder.length;
            this.state = 'finished';

            // 完赛烟花
            const pos = this.player.getWorldPosition();
            this.particles.emitFireworks(pos);
            this._fireworkTimer = 0;

            this._addTimeout(() => this._showResults(), 1500);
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
            raceDistance: this.currentRaceDistance,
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
            this.currentRaceDistance,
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
        // 清理所有待执行的setTimeout
        this._clearAllTimeouts();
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
            ...unfinished.map(r => ({ ...r, status: `${Math.floor(r.distance / this.currentRaceDistance * 100)}%` }))
        ];

        const rank = fullRanking.findIndex(r => r.isPlayer) + 1;
        const basePrize = CONFIG.PRIZE_MONEY[Math.min(rank - 1, CONFIG.PRIZE_MONEY.length - 1)];
        const prize = Math.floor(basePrize * this.currentPrizeMult);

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
            const u5 = this.save.checkAchievement('win5', true);
            this._showAchievementPopups(u5);
        }
        if (!this.wasHitThisRace && this.player.finished) {
            const u3 = this.save.checkAchievement('noHit', true);
            this._showAchievementPopups(u3);
        }

        // 赛后统计更新（每帧检测改为比赛结束时统一更新）
        this.save.updateStats('maxCombo', this.combat.comboCount);
        this.save.updateStats('maxSpeed', this.player.speed);

        // 检查速度成就（140%和160%）
        if (this.player.speed >= CONFIG.MAX_SPEED * 1.6) {
            const us = this.save.checkAchievement('maxSpeed160', true);
            this._showAchievementPopups(us);
        } else if (this.player.speed >= CONFIG.MAX_SPEED * 1.4) {
            const us = this.save.checkAchievement('maxSpeed', true);
            this._showAchievementPopups(us);
        }

        // 检查累计成就
        const cumUnlocks = this.save.checkCumulativeAchievements();
        this._showAchievementPopups(cumUnlocks);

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
