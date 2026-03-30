// 输入管理器
export class InputManager {
    constructor() {
        this.keys = {};
        this.justPressed = {};
        this._setupListeners();
    }

    _setupListeners() {
        window.addEventListener('keydown', (e) => {
            if (!this.keys[e.code]) {
                this.justPressed[e.code] = true;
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

    wasJustPressed(code) {
        const val = !!this.justPressed[code];
        this.justPressed[code] = false;
        return val;
    }

    clearJustPressed() {
        this.justPressed = {};
    }

    get accelerate() { return this.isPressed('ArrowUp') || this.isPressed('KeyW'); }
    get brake() { return this.isPressed('ArrowDown') || this.isPressed('KeyS'); }
    get left() { return this.isPressed('ArrowLeft') || this.isPressed('KeyA'); }
    get right() { return this.isPressed('ArrowRight') || this.isPressed('KeyD'); }
    get attackLeft() { return this.wasJustPressed('KeyQ') || this.wasJustPressed('KeyJ'); }
    get attackRight() { return this.wasJustPressed('KeyE') || this.wasJustPressed('KeyK'); }
    get chargingLeft() { return this.isPressed('KeyQ') || this.isPressed('KeyJ'); }
    get chargingRight() { return this.isPressed('KeyE') || this.isPressed('KeyK'); }
    get boost() { return this.wasJustPressed('ShiftLeft') || this.wasJustPressed('ShiftRight'); }
    get useItem() { return this.wasJustPressed('KeyF') || this.wasJustPressed('Space'); }
    get ultimate() { return this.wasJustPressed('KeyR'); }
    get airTrickLeft() { return this.wasJustPressed('KeyQ') || this.wasJustPressed('KeyJ'); }
    get airTrickRight() { return this.wasJustPressed('KeyE') || this.wasJustPressed('KeyK'); }
    get enter() { return this.wasJustPressed('Enter'); }
}
