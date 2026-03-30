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
};

export class SaveSystem {
    constructor() {
        this.data = this._load();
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

    save() {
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

    // 添加金币
    addCoins(amount) {
        this.data.coins += amount;
        this.save();
    }

    // 解锁角色
    unlockChar(charId) {
        if (!this.data.unlockedChars.includes(charId)) {
            this.data.unlockedChars.push(charId);
            this.save();
            return true;
        }
        return false;
    }

    isCharUnlocked(charId) {
        return this.data.unlockedChars.includes(charId);
    }

    // 选择角色
    selectChar(charId) {
        this.data.selectedChar = charId;
        this.save();
    }

    getSelectedChar() {
        return this.data.selectedChar;
    }

    // 记录比赛结果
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
        this.save();
    }

    // 检查并解锁成就
    checkAchievement(conditionId, value) {
        const mapping = {
            winFirst: () => this.data.totalWins >= 1,
            win3: () => this.data.totalWins >= 3,
            combo5: () => value >= 5,
            combo10: () => value >= 10,
            noHit: () => value === true,
            maxSpeed: () => value === true,
            longDrift: () => value === true,
            ultKO: () => value >= 2,
            allItems: () => value === true,
            airTrick: () => value === true,
        };

        const newUnlocks = [];
        for (const ach of ACHIEVEMENTS) {
            if (this.data.achievements.includes(ach.id)) continue;
            if (ach.condition === conditionId && mapping[conditionId] && mapping[conditionId]()) {
                this.data.achievements.push(ach.id);
                newUnlocks.push(ach);
            }
        }
        if (newUnlocks.length > 0) this.save();
        return newUnlocks;
    }

    // 更新统计（仅在值变化时保存，避免每帧写入）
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
        if (key === 'itemUsed' && !this.data.stats.itemsUsed.includes(value)) {
            this.data.stats.itemsUsed.push(value);
            changed = true;
        }
        if (changed) this.save();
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
}
