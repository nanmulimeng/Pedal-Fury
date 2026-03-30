// 存档系统 - localStorage持久化
import { ACHIEVEMENTS } from './config.js';

const SAVE_KEY = 'pedalFury_save';

const DEFAULT_SAVE = {
    coins: 0,
    totalRaces: 0,
    totalWins: 0,
    bestTimes: {},         // { trackId: time }
    unlockedChars: ['speed'], // 初始解锁第一个角色
    selectedChar: 'speed',
    achievements: [],       // 已解锁成就ID列表
    records: [],            // 排行榜 [{ rank, time, char, date }]
    stats: {
        maxCombo: 0,
        maxSpeed: 0,
        totalKO: 0,
        totalDrift: 0,
        itemsUsed: [],
    },
    hasSeenTutorial: false, // 是否看过新手教程
};

export class SaveSystem {
    constructor() {
        this.data = this._load();
        this._pendingSave = false; // 是否有待保存的数据
        this._saveTimeout = null;  // 保存定时器
        this._setupBeforeUnload(); // 页面关闭时保存
    }

    // 设置页面关闭时的保存
    _setupBeforeUnload() {
        window.addEventListener('beforeunload', () => {
            if (this._pendingSave || this._saveTimeout) {
                this._doSave();
            }
        });
    }

    _load() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (raw) {
                const saved = JSON.parse(raw);
                // 合并默认值（防止旧存档缺少新字段）
                return { ...DEFAULT_SAVE, ...saved, stats: { ...DEFAULT_SAVE.stats, ...(saved.stats || {}) } };
            }
        } catch (e) {
            console.warn('存档读取失败:', e);
        }
        return { ...DEFAULT_SAVE, stats: { ...DEFAULT_SAVE.stats } };
    }

    // 延迟保存（防抖），避免每帧写入
    save(immediate = false) {
        if (this._saveTimeout) {
            clearTimeout(this._saveTimeout);
        }

        if (immediate) {
            this._doSave();
        } else {
            this._pendingSave = true;
            this._saveTimeout = setTimeout(() => {
                this._doSave();
            }, 500); // 500ms防抖延迟
        }
    }

    _doSave() {
        this._pendingSave = false;
        this._saveTimeout = null;
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
        } catch (e) {
            console.warn('存档保存失败:', e);
            // 尝试重新保存（某些浏览器localStorage满后偶发可以成功）
            try {
                setTimeout(() => {
                    try {
                        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
                    } catch (retryErr) {
                        console.error('存档保存持续失败:', retryErr);
                    }
                }, 100);
            } catch (_) { /* ignore nested errors */ }
        }
    }

    // 添加金币（立即保存）
    addCoins(amount) {
        this.data.coins += amount;
        this.save(true); // 立即保存
    }

    // 解锁角色（立即保存）
    unlockChar(charId) {
        if (!this.data.unlockedChars.includes(charId)) {
            this.data.unlockedChars.push(charId);
            this.save(true); // 立即保存
            return true;
        }
        return false;
    }

    isCharUnlocked(charId) {
        return this.data.unlockedChars.includes(charId);
    }

    // 选择角色（延迟保存）
    selectChar(charId) {
        this.data.selectedChar = charId;
        this.save(); // 延迟保存
    }

    getSelectedChar() {
        return this.data.selectedChar;
    }

    // 记录比赛结果（立即保存）
    recordRace(rank, time, charId) {
        this.data.totalRaces++;
        if (rank === 1) this.data.totalWins++;
        this.data.records.push({
            rank, time, char: charId,
            date: Date.now(),
        });
        // 只保留最近20条记录
        if (this.data.records.length > 20) {
            this.data.records = this.data.records.slice(-20);
        }
        this.save(true); // 立即保存
    }

    // 检查并解锁成就
    checkAchievement(conditionId, value) {
        const mapping = {
            winFirst: () => this.data.totalWins >= 1,
            win3: () => this.data.totalWins >= 3,
            win5: () => this.data.totalWins >= 5,
            combo5: () => value >= 5,
            combo10: () => value >= 10,
            combo20: () => value >= 20,
            noHit: () => value === true,
            maxSpeed: () => value === true,
            maxSpeed160: () => value === true,
            longDrift: () => value === true,
            longDrift5: () => value >= 5,
            ultKO: () => value >= 2,
            ultKO4: () => value >= 4,
            allItems: () => value === true,
            airTrick: () => value === true,
            // 累计成就
            totalKO10: () => this.data.stats.totalKO >= 10,
            totalKO50: () => this.data.stats.totalKO >= 50,
            totalKO100: () => this.data.stats.totalKO >= 100,
            totalDrift10: () => this.data.stats.totalDrift >= 10,
            totalDrift30: () => this.data.stats.totalDrift >= 30,
            totalDrift100: () => this.data.stats.totalDrift >= 100,
            play10: () => this.data.totalRaces >= 10,
            play50: () => this.data.totalRaces >= 50,
        };

        const newUnlocks = [];
        for (const ach of ACHIEVEMENTS) {
            // 分阶段成就检查：需要先解锁前一阶段
            if (this.data.achievements.includes(ach.id)) continue;
            if (ach.condition !== conditionId) continue;
            if (!mapping[conditionId]) continue;

            // 检查分阶段成就的前置条件
            if (ach.tiered && ach.tier > 1) {
                const prevTierId = ach.id.replace(String(ach.tier), String(ach.tier - 1));
                if (!this.data.achievements.includes(prevTierId)) continue;
            }

            if (mapping[conditionId]()) {
                this.data.achievements.push(ach.id);
                newUnlocks.push(ach);
            }
        }
        if (newUnlocks.length > 0) this.save(true); // 成就解锁立即保存
        return newUnlocks;
    }

    // 检查累计成就（比赛结束后调用）
    checkCumulativeAchievements() {
        const newUnlocks = [];
        const conditions = ['totalKO10', 'totalKO50', 'totalKO100', 'totalDrift10', 'totalDrift30', 'totalDrift100', 'play10', 'play50'];
        for (const cond of conditions) {
            const ach = ACHIEVEMENTS.find(a => a.condition === cond);
            if (!ach || this.data.achievements.includes(ach.id)) continue;

            const mapping = {
                totalKO10: () => this.data.stats.totalKO >= 10,
                totalKO50: () => this.data.stats.totalKO >= 50,
                totalKO100: () => this.data.stats.totalKO >= 100,
                totalDrift10: () => this.data.stats.totalDrift >= 10,
                totalDrift30: () => this.data.stats.totalDrift >= 30,
                totalDrift100: () => this.data.stats.totalDrift >= 100,
                play10: () => this.data.totalRaces >= 10,
                play50: () => this.data.totalRaces >= 50,
            };
            if (mapping[cond] && mapping[cond]()) {
                this.data.achievements.push(ach.id);
                newUnlocks.push(ach);
            }
        }
        if (newUnlocks.length > 0) this.save(true); // 成就解锁立即保存
        return newUnlocks;
    }

    // 更新统计（延迟保存）
    updateStats(key, value) {
        let changed = false;
        if (key === 'maxCombo' && value > this.data.stats.maxCombo) {
            this.data.stats.maxCombo = value;
            changed = true;
        }
        if (key === 'maxSpeed' && value > this.data.stats.maxSpeed) {
            this.data.stats.maxSpeed = value;
            changed = true;
        }
        if (key === 'totalKO' && value > 0) {
            this.data.stats.totalKO += value;
            changed = true;
        }
        if (key === 'totalDrift' && value > 0) {
            this.data.stats.totalDrift += value;
            changed = true;
        }
        if (key === 'itemUsed' && !this.data.stats.itemsUsed.includes(value)) {
            this.data.stats.itemsUsed.push(value);
            changed = true;
        }
        if (changed) this.save(); // 延迟保存（500ms防抖）
    }

    getRecords() {
        return [...this.data.records].sort((a, b) => a.time - b.time);
    }

    getAchievements() {
        return ACHIEVEMENTS.map(a => ({
            ...a,
            unlocked: this.data.achievements.includes(a.id),
        }));
    }

    resetItemsUsed() {
        this.data.stats.itemsUsed = [];
    }

    hasSeenTutorial() {
        return this.data.hasSeenTutorial;
    }

    markTutorialSeen() {
        if (!this.data.hasSeenTutorial) {
            this.data.hasSeenTutorial = true;
            this.save(); // 延迟保存
        }
    }
}
