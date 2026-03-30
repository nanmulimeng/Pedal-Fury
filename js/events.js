// 赛中动态事件系统
import { CONFIG } from './config.js';

const EVENT_TYPES = [
    {
        id: 'frenzy',
        name: '⚡ 疯狂时刻！',
        desc: '全员速度翻倍！',
        color: '#ff4444',
        affectsAll: true,
    },
    {
        id: 'storm',
        name: '🌧️ 暴风雨来临！',
        desc: '视野受限 路面打滑！',
        color: '#6688cc',
        affectsAll: true,
    },
    {
        id: 'energyRain',
        name: '✨ 能量雨！',
        desc: '所有人能量快速恢复！',
        color: '#ffdd00',
        affectsAll: true,
    },
    // 新增事件
    {
        id: 'roadClear',
        name: '🧹 路障清除！',
        desc: '清除前方所有障碍物！',
        color: '#44ff88',
        affectsAll: false,
        isPositive: true,
    },
    {
        id: 'shieldStorm',
        name: '🛡️ 护盾风暴！',
        desc: '所有人获得2秒护盾！',
        color: '#88ccff',
        affectsAll: true,
        isPositive: true,
    },
    {
        id: 'itemRain',
        name: '📦 道具雨！',
        desc: '赛道两侧随机掉落道具！',
        color: '#ff88cc',
        affectsAll: true,
        isPositive: true,
    },
    // 对落后者有利的事件（帮助扳回差距）
    {
        id: 'catchUp',
        name: '🚀 追赶时刻！',
        desc: '全员加速！落后者加成更高！',
        color: '#ffaa44',
        affectsAll: true,
        isCatchUp: true,
    },
];

// 玩家可触发的道具类型
export const EVENT_ORB_TYPES = [
    { id: 'event_orb_1', name: '事件触发球', color: 0xffdd00, emoji: '🔮', eventId: 'roadClear' },
    { id: 'event_orb_2', name: '事件触发球', color: 0x88ccff, emoji: '🔮', eventId: 'shieldStorm' },
    { id: 'event_orb_3', name: '事件触发球', color: 0xff88cc, emoji: '🔮', eventId: 'itemRain' },
];

export class EventSystem {
    constructor() {
        this.activeEvent = null;
        this.eventTimer = 0;
        this.nextEventTime = CONFIG.EVENT_INTERVAL_MIN +
            Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
        this.elapsedTime = 0;
        this._pendingPlayerEvent = null; // 待处理的玩家触发事件
        this._eventLock = false; // 事件处理锁，防止竞争
    }

    update(dt, playerDistance, playerRank) {
        this.elapsedTime += dt;

        // 活跃事件倒计时
        if (this.activeEvent) {
            this.eventTimer -= dt;
            if (this.eventTimer <= 0) {
                this.activeEvent = null;
                this._eventLock = false; // 释放锁
            }
            return;
        }

        // 处理待处理的玩家事件（优先级最高）
        if (this._pendingPlayerEvent && !this._eventLock) {
            this._eventLock = true;
            this.activeEvent = this._pendingPlayerEvent;
            this.eventTimer = CONFIG.EVENT_DURATION;
            this._pendingPlayerEvent = null;
            return;
        }

        // 触发新随机事件（仅在无活跃事件且没有待处理玩家事件时）
        if (this.elapsedTime >= this.nextEventTime && !this._eventLock) {
            this._eventLock = true;
            this._triggerRandom(playerRank);
            this.elapsedTime = 0;
            this.nextEventTime = CONFIG.EVENT_INTERVAL_MIN +
                Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
        }
    }

    _triggerRandom(playerRank) {
        // 追赶事件根据排名决定触发概率
        const catchUpEvent = EVENT_TYPES.find(e => e.isCatchUp);
        if (catchUpEvent) {
            // 落后时(4-6名)60%概率触发，领先时(1-3名)15%概率触发
            const catchUpChance = playerRank > 3 ? 0.6 : 0.15;
            if (Math.random() < catchUpChance) {
                this.activeEvent = catchUpEvent;
                this.eventTimer = CONFIG.EVENT_DURATION;
                return;
            }
        }
        // 从所有事件中随机选择（排除catchUp，因为已单独处理）
        const pool = EVENT_TYPES.filter(e => !e.isCatchUp);
        const event = pool[Math.floor(Math.random() * pool.length)];
        this.activeEvent = event;
        this.eventTimer = CONFIG.EVENT_DURATION;
    }

    // 玩家触发事件（通过道具）
    triggerPlayerEvent(eventId) {
        const event = EVENT_TYPES.find(e => e.id === eventId);
        // 队列机制：仅在没有待处理事件时添加
        if (event && !this._pendingPlayerEvent) {
            this._pendingPlayerEvent = event;
            return true; // 返回是否成功加入队列
        }
        return false;
    }

    // 获取追赶事件的受益者（不在前三名的）
    getCatchUpBeneficiary(playerRank) {
        return playerRank > 3;
    }

    isActive(eventId) {
        return this.activeEvent && this.activeEvent.id === eventId;
    }

    getActiveEvent() {
        return this.activeEvent;
    }

    getRemainingTime() {
        return Math.max(0, this.eventTimer);
    }

    // 重置事件系统（比赛开始时调用）
    reset() {
        this.activeEvent = null;
        this.eventTimer = 0;
        this._pendingPlayerEvent = null;
        this._eventLock = false;
        this.elapsedTime = 0;
        this.nextEventTime = CONFIG.EVENT_INTERVAL_MIN +
            Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
    }
}
