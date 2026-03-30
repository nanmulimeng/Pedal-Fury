// 赛中动态事件系统
import { CONFIG } from './config.js';

const EVENT_TYPES = [
    {
        id: 'frenzy',
        name: '⚡ 疯狂时刻！',
        desc: '全员速度翻倍！',
        color: '#ff4444',
    },
    {
        id: 'storm',
        name: '🌧️ 暴风雨来临！',
        desc: '视野受限 路面打滑！',
        color: '#6688cc',
    },
    {
        id: 'energyRain',
        name: '✨ 能量雨！',
        desc: '所有人能量快速恢复！',
        color: '#ffdd00',
    },
];

export class EventSystem {
    constructor() {
        this.activeEvent = null;
        this.eventTimer = 0;
        this.nextEventTime = CONFIG.EVENT_INTERVAL_MIN +
            Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
        this.elapsedTime = 0;
    }

    update(dt) {
        this.elapsedTime += dt;

        // 活跃事件倒计时
        if (this.activeEvent) {
            this.eventTimer -= dt;
            if (this.eventTimer <= 0) {
                this.activeEvent = null;
            }
            return;
        }

        // 触发新事件
        if (this.elapsedTime >= this.nextEventTime) {
            this._triggerRandom();
            this.elapsedTime = 0;
            this.nextEventTime = CONFIG.EVENT_INTERVAL_MIN +
                Math.random() * (CONFIG.EVENT_INTERVAL_MAX - CONFIG.EVENT_INTERVAL_MIN);
        }
    }

    _triggerRandom() {
        const event = EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)];
        this.activeEvent = event;
        this.eventTimer = CONFIG.EVENT_DURATION;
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
}
