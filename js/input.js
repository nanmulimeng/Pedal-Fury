// 输入管理器
export class InputManager {
    constructor() {
        this.keys = {};
        this._justPressedCodes = {}; // 按键码 -> 是否在当前帧被按下
        this._consumed = {}; // 已消费过的按键码（每帧清理）
        this._setupListeners();
    }

    _setupListeners() {
        window.addEventListener('keydown', (e) => {
            if (!this.keys[e.code]) {
                this._justPressedCodes[e.code] = true;
            }
            this.keys[e.code] = true;
            // 防止方向键滚动页面
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF'].includes(e.code)) {
                e.preventDefault();
            }
        });
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
    }

    isPressed(code) {
        return !!this.keys[code];
    }

    // 检查按键是否刚刚按下（每帧可多次调用，不影响状态）
    checkJustPressed(code) {
        return !!(this._justPressedCodes[code] && !this._consumed[code]);
    }

    // 消费 justPressed 状态（调用后该按键的本帧状态被标记为已消费）
    consumeJustPressed(code) {
        this._consumed[code] = true;
    }

    // 每帧调用一次，清除过期的 justPressed 和消费标记
    endFrame() {
        this._justPressedCodes = {};
        this._consumed = {};
    }

    clearJustPressed() {
        this._justPressedCodes = {};
        this._consumed = {};
    }

    get accelerate() { return this.isPressed('ArrowUp') || this.isPressed('KeyW'); }
    get brake() { return this.isPressed('ArrowDown') || this.isPressed('KeyS'); }
    get left() { return this.isPressed('ArrowLeft') || this.isPressed('KeyA'); }
    get right() { return this.isPressed('ArrowRight') || this.isPressed('KeyD'); }

    // 攻击：消费 KeyQ/KeyJ 的 justPressed 状态
    get attackLeft() {
        // 空中状态不触发普通攻击（由airTrick处理）
        return this.checkJustPressed('KeyQ') || this.checkJustPressed('KeyJ');
    }
    get attackRight() {
        return this.checkJustPressed('KeyE') || this.checkJustPressed('KeyK');
    }

    // 消费攻击按键（在攻击动作确认命中后调用）
    consumeAttackKeys() {
        this.consumeJustPressed('KeyQ');
        this.consumeJustPressed('KeyJ');
        this.consumeJustPressed('KeyE');
        this.consumeJustPressed('KeyK');
    }

    get chargingLeft() { return this.isPressed('KeyQ') || this.isPressed('KeyJ'); }
    get chargingRight() { return this.isPressed('KeyE') || this.isPressed('KeyK'); }
    get boost() {
        const pressed = this.checkJustPressed('ShiftLeft') || this.checkJustPressed('ShiftRight');
        if (pressed) {
            this.consumeJustPressed('ShiftLeft');
            this.consumeJustPressed('ShiftRight');
        }
        return pressed;
    }
    get useItem() {
        const pressed = this.checkJustPressed('KeyF') || this.checkJustPressed('Space');
        if (pressed) {
            this.consumeJustPressed('KeyF');
            this.consumeJustPressed('Space');
        }
        return pressed;
    }
    get ultimate() {
        const pressed = this.checkJustPressed('KeyR');
        if (pressed) this.consumeJustPressed('KeyR');
        return pressed;
    }

    // 空中特技：独立于攻击的按键状态，不与攻击冲突
    // 返回原始按键状态，由调用方决定是否消费
    get airTrickLeft() {
        return this.checkJustPressed('KeyQ') || this.checkJustPressed('KeyJ');
    }
    get airTrickRight() {
        return this.checkJustPressed('KeyE') || this.checkJustPressed('KeyK');
    }

    // 消费特技按键
    consumeAirTrickKeys() {
        this.consumeJustPressed('KeyQ');
        this.consumeJustPressed('KeyJ');
        this.consumeJustPressed('KeyE');
        this.consumeJustPressed('KeyK');
    }

    get enter() {
        const pressed = this.checkJustPressed('Enter');
        if (pressed) this.consumeJustPressed('Enter');
        return pressed;
    }
}
