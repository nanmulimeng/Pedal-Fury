// HUD 界面管理
export class HUD {
    constructor() {
        this._lastUpdate = {};
        this._createElements();
    }

    _createElements() {
        // HUD容器
        this.container = document.getElementById('hud');

        // 速度表
        this.speedEl = document.getElementById('speed-value');
        this.speedBar = document.getElementById('speed-bar');
        this.speedPanel = this.speedEl ? this.speedEl.closest('.speed-panel') : null;

        // 血量条
        this.healthBar = document.getElementById('health-bar');
        this.healthText = document.getElementById('health-text');
        this.healthPanel = this.healthBar ? this.healthBar.closest('.health-panel') : null;

        // 排名
        this.rankEl = document.getElementById('rank-value');
        this.rankPanel = document.getElementById('rank-panel');

        // 进度
        this.progressBar = document.getElementById('progress-bar');
        this.progressText = document.getElementById('progress-text');
        this.progressPanel = document.getElementById('progress-panel');

        // 消息
        this.messageEl = document.getElementById('message');
        this.messageTimer = 0;

        // 打击提示
        this.hitIndicator = document.getElementById('hit-indicator');
        this.hitTimer = 0;

        // 能量条
        this.energyBar = document.getElementById('energy-bar');
        this.energyText = document.getElementById('energy-text');

        // 道具栏
        this.itemSlot = document.getElementById('item-slot');

        // 尾流提示
        this.draftIndicator = document.getElementById('draft-indicator');

        // 冲刺闪屏
        this.boostFlash = document.getElementById('boost-flash');

        // 小地图
        this.minimapCanvas = document.getElementById('minimap');
        this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

        // 连击显示
        this.comboDisplay = document.getElementById('combo-display');

        // 事件横幅
        this.eventBanner = document.getElementById('event-banner');

        // 蓄力条
        this.chargeContainer = document.getElementById('charge-bar-container');
        this.chargeBar = document.getElementById('charge-bar');
    }

    update(dt, playerData) {
        // 速度（仅值变化时更新）
        const speed = Math.floor(playerData.speed);
        if (this._lastUpdate.speed !== speed) {
            this.speedEl.textContent = speed;
            this._lastUpdate.speed = speed;
        }
        const speedPercent = (speed / playerData.maxSpeed) * 100;
        const bg = speedPercent > 80 ? 'linear-gradient(90deg, #ff4444, #ff6666)' : speedPercent > 50 ? 'linear-gradient(90deg, #ff9900, #ffcc00)' : 'linear-gradient(90deg, #44ff44, #88ff44)';
        if (this._lastUpdate.speedBg !== bg) {
            this.speedBar.style.width = speedPercent + '%';
            this.speedBar.style.background = bg;
            this._lastUpdate.speedBg = bg;
        }

        // 血量
        const healthPercent = (playerData.health / playerData.maxHealth) * 100;
        if (this._lastUpdate.healthPercent !== healthPercent) {
            this.healthBar.style.width = healthPercent + '%';
            this.healthText.textContent = Math.ceil(playerData.health);
            const hBg = healthPercent > 50 ? 'linear-gradient(180deg, #44ff66, #00cc44)' : healthPercent > 25 ? 'linear-gradient(180deg, #ffcc00, #ffaa00)' : 'linear-gradient(180deg, #ff6666, #ff3333)';
            this.healthBar.style.background = hBg;
            this._lastUpdate.healthPercent = healthPercent;
        }

        // 排名（仅变化时更新）
        if (this._lastUpdate.rank !== playerData.rank) {
            this.rankEl.textContent = playerData.rank;
            this._lastUpdate.rank = playerData.rank;
        }

        // 进度
        const progress = Math.min(100, (playerData.distance / playerData.raceDistance) * 100);
        if (this._lastUpdate.progress !== Math.floor(progress)) {
            this.progressBar.style.width = progress + '%';
            this.progressText.textContent = Math.floor(progress) + '%';
            this._lastUpdate.progress = Math.floor(progress);
        }

        // 高速时自动降低次要UI透明度（排名、进度），让玩家专注速度
        const speedRatio = playerData.speed / playerData.maxSpeed;
        const secondaryOpacity = speedRatio > 1.0 ? 0.3 : speedRatio > 0.8 ? 0.5 : 1.0;
        if (this.rankPanel) this.rankPanel.style.opacity = secondaryOpacity;
        if (this.progressPanel) this.progressPanel.style.opacity = secondaryOpacity;

        // 能量
        if (playerData.energy !== undefined) {
            const energyPercent = (playerData.energy / playerData.maxEnergy) * 100;
            if (this._lastUpdate.energyPercent !== Math.floor(energyPercent)) {
                this.energyBar.style.width = energyPercent + '%';
                this.energyText.textContent = Math.floor(playerData.energy);
                this._lastUpdate.energyPercent = Math.floor(energyPercent);
            }
            if (energyPercent >= 100) {
                this.energyBar.style.background = 'linear-gradient(180deg, #ffcc00, #ff8800)';
                this.energyBar.style.boxShadow = '0 0 12px rgba(255,204,0,0.8)';
                this.energyBar.style.animation = 'energyFullPulse 0.5s ease-in-out infinite alternate';
            } else if (energyPercent >= 50) {
                this.energyBar.style.background = 'linear-gradient(180deg, #00eeff, #0088cc)';
                this.energyBar.style.boxShadow = 'none';
                this.energyBar.style.animation = 'none';
            } else {
                this.energyBar.style.background = 'linear-gradient(180deg, #0099bb, #006688)';
                this.energyBar.style.boxShadow = 'none';
                this.energyBar.style.animation = 'none';
            }
        }

        // 护盾/磁铁状态指示（同时存在时两者都显示）
        if (playerData.shieldTimer > 0 && playerData.magnetTimer > 0) {
            this.energyText.textContent = '🛡️🧲';
        } else if (playerData.shieldTimer > 0) {
            this.energyText.textContent = '🛡️';
        } else if (playerData.magnetTimer > 0) {
            this.energyText.textContent = '🧲';
        }

        // 尾流提示
        if (this.draftIndicator) {
            this.draftIndicator.style.opacity = playerData.isDrafting ? '1' : '0';
        }

        // 消息
        if (this.messageTimer > 0) {
            this.messageTimer -= dt;
            if (this.messageTimer <= 0) {
                this.messageEl.style.opacity = '0';
            }
        }

        // 打击提示
        if (this.hitTimer > 0) {
            this.hitTimer -= dt;
            this.hitIndicator.style.opacity = Math.max(0, this.hitTimer * 3);
            if (this.hitTimer <= 0) {
                this.hitIndicator.style.display = 'none';
            }
        }
    }

    showMessage(text, duration = 2) {
        this.messageEl.textContent = text;
        this.messageEl.style.opacity = '1';
        this.messageTimer = duration;
        // 重新触发弹跳动画
        this.messageEl.style.animation = 'none';
        void this.messageEl.offsetWidth; // 强制reflow
        this.messageEl.style.animation = 'msgPop 0.3s cubic-bezier(0.175,0.885,0.32,1.275)';
    }

    showHitEffect(text) {
        this.hitIndicator.textContent = text;
        this.hitIndicator.style.display = 'block';
        this.hitIndicator.style.opacity = '1';
        this.hitTimer = 0.5;
        // 重新触发弹跳动画
        this.hitIndicator.style.animation = 'none';
        void this.hitIndicator.offsetWidth;
        this.hitIndicator.style.animation = 'hitPop 0.25s cubic-bezier(0.175,0.885,0.32,1.275)';
    }

    updateEvent(event, remainingTime) {
        if (!this.eventBanner) return;
        if (event) {
            this.eventBanner.textContent = `${event.name} ${Math.ceil(remainingTime)}s`;
            this.eventBanner.style.opacity = '1';
            this.eventBanner.style.borderColor = event.color;
        } else {
            this.eventBanner.style.opacity = '0';
        }
    }

    updateCharge(chargePercent) {
        if (!this.chargeContainer || !this.chargeBar) return;
        if (chargePercent > 0) {
            this.chargeContainer.style.opacity = '1';
            this.chargeBar.style.height = Math.min(100, chargePercent * 100) + '%';
            this.chargeBar.style.background = chargePercent >= 1 ? '#ff4444' : '#ffaa00';
        } else {
            this.chargeContainer.style.opacity = '0';
        }
    }

    updateCombo(comboCount, comboTimer) {
        if (!this.comboDisplay) return;
        if (comboCount >= 2 && comboTimer > 0) {
            this.comboDisplay.textContent = `${comboCount}连击!`;
            this.comboDisplay.className = 'combo-active';
            const scale = Math.min(1 + comboCount * 0.1, 2.0);
            this.comboDisplay.style.transform = `translateX(-50%) scale(${scale})`;
            if (comboCount >= 5) {
                this.comboDisplay.style.color = '#ff4444';
            } else {
                this.comboDisplay.style.color = '#ffcc00';
            }
        } else {
            this.comboDisplay.className = '';
            this.comboDisplay.style.transform = 'translateX(-50%) scale(1)';
        }
    }

    setMinimapData(roadData) {
        if (!roadData) return;
        this._minimapPath = roadData.points;
        this._minimapBounds = roadData.bounds;
        // 预计算归一化坐标
        const b = this._minimapBounds;
        const rangeX = (b.maxX - b.minX) || 1;
        const rangeZ = (b.maxZ - b.minZ) || 1;
        const scale = Math.max(rangeX, rangeZ);
        const pad = 12;
        const w = this.minimapCanvas.width;
        const h = this.minimapCanvas.height;
        this._mmScale = (Math.min(w, h) - pad * 2) / scale;
        this._mmOffX = w / 2 - ((b.minX + b.maxX) / 2) * this._mmScale;
        this._mmOffZ = h / 2 - ((b.minZ + b.maxZ) / 2) * this._mmScale;
    }

    _mmProject(x, z) {
        return {
            x: x * this._mmScale + this._mmOffX,
            y: z * this._mmScale + this._mmOffZ,
        };
    }

    updateMinimap(playerDist, playerLateral, opponents, raceDistance, curveLength) {
        const ctx = this.minimapCtx;
        if (!ctx || !this._minimapPath) return;
        const w = this.minimapCanvas.width;
        const h = this.minimapCanvas.height;

        // 清空
        ctx.clearRect(0, 0, w, h);

        // 背景
        ctx.fillStyle = 'rgba(20, 40, 20, 0.85)';
        ctx.fillRect(0, 0, w, h);

        // 画赛道路径 - 分区域颜色
        const pts = this._minimapPath;
        const zoneColors = ['#9cb8c8', '#4ade80', '#a8b8a0', '#7ec8e3'];
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < pts.length; i++) {
            const zoneIdx = Math.min(3, Math.floor(pts[i].t * 4));
            ctx.strokeStyle = zoneColors[zoneIdx];
            ctx.beginPath();
            const p0 = this._mmProject(pts[i - 1].x, pts[i - 1].z);
            const p1 = this._mmProject(pts[i].x, pts[i].z);
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
        }

        // 终点标记
        const finishT = raceDistance / (curveLength || raceDistance);
        const finishIdx = Math.min(pts.length - 1, Math.round(finishT * (pts.length - 1)));
        const fp = this._mmProject(pts[finishIdx].x, pts[finishIdx].z);
        ctx.fillStyle = '#ff4444';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🏁', fp.x, fp.y - 6);

        // 画对手
        for (const opp of opponents) {
            if (!opp.ai) continue;
            const oppT = Math.max(0, Math.min(1, opp.distance / (curveLength || raceDistance)));
            const oppIdx = Math.min(pts.length - 1, Math.round(oppT * (pts.length - 1)));
            const op = this._mmProject(pts[oppIdx].x, pts[oppIdx].z);

            const profile = opp.ai;
            if (typeof profile.color === 'number') {
                const r = (profile.color >> 16) & 0xff;
                const g = (profile.color >> 8) & 0xff;
                const b = profile.color & 0xff;
                ctx.fillStyle = `rgb(${r},${g},${b})`;
            } else {
                ctx.fillStyle = '#aaa';
            }
            ctx.beginPath();
            ctx.arc(op.x, op.y, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // 画玩家
        const playerT = Math.max(0, Math.min(1, playerDist / (curveLength || raceDistance)));
        const playerIdx = Math.min(pts.length - 1, Math.round(playerT * (pts.length - 1)));
        const pp = this._mmProject(pts[playerIdx].x, pts[playerIdx].z);

        // 玩家光晕
        ctx.fillStyle = 'rgba(255, 50, 50, 0.3)';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 8, 0, Math.PI * 2);
        ctx.fill();
        // 玩家点
        ctx.fillStyle = '#ff2222';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 进度文字 + 区域名
        const progress = Math.min(100, Math.floor(playerDist / raceDistance * 100));
        const zoneNames = ['城市', '公园', '山岭', '海岸'];
        const currentZone = zoneNames[Math.min(3, Math.floor(playerT * 4))];
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${currentZone} ${progress}%`, w / 2, h - 6);
    }

    updateItem(item) {
        if (!this.itemSlot) return;
        if (item) {
            this.itemSlot.textContent = item.emoji;
            this.itemSlot.className = 'item-slot-full';
        } else {
            this.itemSlot.textContent = '-';
            this.itemSlot.className = 'item-slot-empty';
        }
    }

    showBoostEffect(active) {
        if (this.boostFlash) {
            this.boostFlash.style.opacity = active ? '1' : '0';
        }
    }

    show() {
        this.container.style.display = 'block';
    }

    hide() {
        this.container.style.display = 'none';
    }
}
