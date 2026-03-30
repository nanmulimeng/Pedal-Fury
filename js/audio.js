// 音效系统 - 使用Web Audio API合成丰富音效
export class AudioSystem {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.bgmGain = null;
        this.sfxGain = null;
        this._init();
    }

    _init() {
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.5;
            this.masterGain.connect(this.ctx.destination);
            this.bgmGain = this.ctx.createGain();
            this.bgmGain.gain.value = 0.25;
            this.bgmGain.connect(this.masterGain);
            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.value = 0.6;
            this.sfxGain.connect(this.masterGain);
        } catch (e) {
            this.enabled = false;
        }
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    // === 链条咔嗒踩踏声 ===
    playPedal(speed) {
        if (!this.enabled || speed < 5) return;
        const t = this.ctx.currentTime;
        // 金属链条咔嗒
        const click = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        click.type = 'triangle';
        click.frequency.setValueAtTime(800 + speed * 8, t);
        click.frequency.exponentialRampToValueAtTime(300, t + 0.02);
        cg.gain.setValueAtTime(0.06, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        // 高通滤波使声音更脆
        const hpf = this.ctx.createBiquadFilter();
        hpf.type = 'highpass';
        hpf.frequency.value = 600;
        click.connect(hpf).connect(cg).connect(this.sfxGain);
        click.start(t);
        click.stop(t + 0.04);
    }

    // === 风声 ===
    startWind() {
        if (!this.enabled || this._windNode) return;
        const bufferSize = 4096;
        this._windNode = this.ctx.createScriptProcessor(bufferSize, 1, 1);
        this._windGain = this.ctx.createGain();
        this._windGain.gain.value = 0;
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'bandpass';
        lpf.frequency.value = 600;
        lpf.Q.value = 0.8;
        this._windNode.onaudioprocess = (e) => {
            const out = e.outputBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) out[i] = Math.random() * 2 - 1;
        };
        this._windNode.connect(lpf).connect(this._windGain).connect(this.sfxGain);
    }

    updateWind(speed) {
        if (!this._windGain) return;
        this._windGain.gain.linearRampToValueAtTime(
            Math.min(speed / 60, 1) * 0.12, this.ctx.currentTime + 0.1);
    }

    // === 拳击命中（肉感重击） ===
    playPunch() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 低频肉体撞击
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(120, t);
        bass.frequency.exponentialRampToValueAtTime(40, t + 0.12);
        bg.gain.setValueAtTime(0.5, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        bass.connect(bg).connect(this.sfxGain);
        bass.start(t);
        bass.stop(t + 0.15);
        // 中频冲击层（带失真效果）
        const mid = this.ctx.createOscillator();
        const mg = this.ctx.createGain();
        mid.type = 'sawtooth';
        mid.frequency.setValueAtTime(250, t);
        mid.frequency.exponentialRampToValueAtTime(80, t + 0.08);
        mg.gain.setValueAtTime(0.2, t);
        mg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        const distortion = this._makeDistortion(200);
        mid.connect(distortion);
        distortion.connect(mg);
        mg.connect(this.sfxGain);
        mid.start(t);
        mid.stop(t + 0.1);
        // 噪声拍击
        this._filteredNoise(0.15, 0.08, 1500, 'lowpass');
    }

    // === 撞车（金属碰撞+碎裂） ===
    playCrash() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 金属撞击
        const metal1 = this.ctx.createOscillator();
        const g1 = this.ctx.createGain();
        metal1.type = 'square';
        metal1.frequency.setValueAtTime(300, t);
        metal1.frequency.exponentialRampToValueAtTime(60, t + 0.3);
        g1.gain.setValueAtTime(0.35, t);
        g1.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        metal1.connect(g1).connect(this.sfxGain);
        metal1.start(t);
        metal1.stop(t + 0.4);
        // 高频金属刮擦
        const metal2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        metal2.type = 'sawtooth';
        metal2.frequency.setValueAtTime(1200, t);
        metal2.frequency.exponentialRampToValueAtTime(200, t + 0.25);
        g2.gain.setValueAtTime(0.12, t);
        g2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        const bpf = this.ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 2000;
        bpf.Q.value = 2;
        metal2.connect(bpf).connect(g2).connect(this.sfxGain);
        metal2.start(t);
        metal2.stop(t + 0.3);
        // 碎裂噪声
        this._filteredNoise(0.25, 0.5, 3000, 'lowpass');
        // 延迟碎片散落声
        this._filteredNoise(0.08, 0.3, 5000, 'highpass', 0.15);
    }

    // === 冲刺加速（涡轮上升音） ===
    playBoost() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 上升音调
        const sweep = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sweep.type = 'sawtooth';
        sweep.frequency.setValueAtTime(150, t);
        sweep.frequency.exponentialRampToValueAtTime(600, t + 0.4);
        sweep.frequency.exponentialRampToValueAtTime(400, t + 1.5);
        sg.gain.setValueAtTime(0.18, t);
        sg.gain.linearRampToValueAtTime(0.12, t + 0.4);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(800, t);
        lpf.frequency.linearRampToValueAtTime(2000, t + 0.4);
        sweep.connect(lpf).connect(sg).connect(this.sfxGain);
        sweep.start(t);
        sweep.stop(t + 2.0);
        // 风噪声层
        this._filteredNoise(0.1, 1.5, 1200, 'bandpass');
    }

    // === 道具拾取（硬币叮当） ===
    playPickup() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        const notes = [880, 1109, 1319, 1760]; // A5 C#6 E6 A6
        notes.forEach((freq, i) => {
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'sine';
            const nt = t + i * 0.06;
            o.frequency.value = freq;
            g.gain.setValueAtTime(0.2, nt);
            g.gain.exponentialRampToValueAtTime(0.001, nt + 0.2);
            o.connect(g).connect(this.sfxGain);
            o.start(nt);
            o.stop(nt + 0.2);
            // 八度泛音
            const h = this.ctx.createOscillator();
            const hg = this.ctx.createGain();
            h.type = 'sine';
            h.frequency.value = freq * 2;
            hg.gain.setValueAtTime(0.06, nt);
            hg.gain.exponentialRampToValueAtTime(0.001, nt + 0.12);
            h.connect(hg).connect(this.sfxGain);
            h.start(nt);
            h.stop(nt + 0.12);
        });
    }

    // === 闪电（电弧放电） ===
    playLightning() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 电弧嗡鸣
        const buzz = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        buzz.type = 'sawtooth';
        buzz.frequency.setValueAtTime(80, t);
        bg.gain.setValueAtTime(0.2, t);
        bg.gain.setValueAtTime(0.3, t + 0.05);
        bg.gain.setValueAtTime(0.1, t + 0.1);
        bg.gain.setValueAtTime(0.25, t + 0.15);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        buzz.connect(bg).connect(this.sfxGain);
        buzz.start(t);
        buzz.stop(t + 0.5);
        // 高频电弧闪烁
        const arc = this.ctx.createOscillator();
        const ag = this.ctx.createGain();
        arc.type = 'square';
        arc.frequency.setValueAtTime(3000, t);
        arc.frequency.exponentialRampToValueAtTime(500, t + 0.3);
        ag.gain.setValueAtTime(0.15, t);
        ag.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        arc.connect(ag).connect(this.sfxGain);
        arc.start(t);
        arc.stop(t + 0.4);
        // 雷声噪声
        this._filteredNoise(0.35, 0.6, 800, 'lowpass');
        this._filteredNoise(0.1, 0.3, 4000, 'highpass', 0.05);
    }

    // === 漂移音效（轮胎尖叫） ===
    playDrift() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 低频摩擦
        const noise = this.ctx.createOscillator();
        const ng = this.ctx.createGain();
        noise.type = 'sawtooth';
        noise.frequency.setValueAtTime(80, t);
        noise.frequency.linearRampToValueAtTime(120, t + 0.3);
        ng.gain.setValueAtTime(0.08, t);
        ng.gain.linearRampToValueAtTime(0.12, t + 0.2);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        const lpf = this.ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 400;
        noise.connect(lpf).connect(ng).connect(this.sfxGain);
        noise.start(t);
        noise.stop(t + 0.5);
        // 高频尖叫层
        this._filteredNoise(0.06, 0.4, 2000, 'highpass');
    }

    // === 大招音效（强力上升和弦） ===
    playUltimate() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        // 上升音阶
        [262, 330, 392, 523].forEach((f, i) => {
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'square';
            const nt = t + i * 0.08;
            o.frequency.value = f;
            g.gain.setValueAtTime(0.2, nt);
            g.gain.exponentialRampToValueAtTime(0.001, nt + 0.3);
            o.connect(g).connect(this.sfxGain);
            o.start(nt);
            o.stop(nt + 0.3);
        });
        // 低频冲击
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(80, t);
        bass.frequency.exponentialRampToValueAtTime(40, t + 0.5);
        bg.gain.setValueAtTime(0.4, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        bass.connect(bg).connect(this.sfxGain);
        bass.start(t);
        bass.stop(t + 0.6);
        this._filteredNoise(0.15, 0.4, 1500, 'bandpass');
    }

    // === 成就解锁音效（庆祝叮当） ===
    playAchievement() {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        const notes = [523, 659, 784, 1047]; // C5 E5 G5 C6
        notes.forEach((freq, i) => {
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'sine';
            const nt = t + i * 0.1;
            o.frequency.value = freq;
            g.gain.setValueAtTime(0.18, nt);
            g.gain.exponentialRampToValueAtTime(0.001, nt + 0.4);
            o.connect(g).connect(this.sfxGain);
            o.start(nt);
            o.stop(nt + 0.4);
            // 泡音
            const h = this.ctx.createOscillator();
            const hg = this.ctx.createGain();
            h.type = 'sine';
            h.frequency.value = freq * 2;
            hg.gain.setValueAtTime(0.05, nt);
            hg.gain.exponentialRampToValueAtTime(0.001, nt + 0.25);
            h.connect(hg).connect(this.sfxGain);
            h.start(nt);
            h.stop(nt + 0.25);
        });
    }

    // === 倒计时提示音（街机风） ===
    playCountdown(isFinal) {
        if (!this.enabled) return;
        const t = this.ctx.currentTime;
        if (isFinal) {
            // GO! 双音和弦 + 上扫
            [523, 784, 1047].forEach((f, i) => {
                const o = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                o.type = i === 0 ? 'square' : 'sine';
                o.frequency.value = f;
                g.gain.setValueAtTime(0.15, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
                o.connect(g).connect(this.sfxGain);
                o.start(t);
                o.stop(t + 0.5);
            });
        } else {
            // 倒计时嘟声
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = 'sine';
            o.frequency.value = 660;
            g.gain.setValueAtTime(0.2, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
            o.connect(g).connect(this.sfxGain);
            o.start(t);
            o.stop(t + 0.25);
            // 短泛音
            const h = this.ctx.createOscillator();
            const hg = this.ctx.createGain();
            h.type = 'sine';
            h.frequency.value = 1320;
            hg.gain.setValueAtTime(0.08, t);
            hg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
            h.connect(hg).connect(this.sfxGain);
            h.start(t);
            h.stop(t + 0.15);
        }
    }

    // === 背景音乐（动感电子节拍） ===
    startBGM() {
        if (!this.enabled || this._bgmInterval) return;
        const bpm = 145;
        const bt = 60 / bpm;
        let beat = 0;
        const bassLine = [55, 55, 65, 55, 73, 73, 65, 55]; // A1 A1 C2 A1 D2 D2 C2 A1
        const melody  = [440, 0, 523, 0, 659, 0, 523, 440]; // A4 rest C5 rest E5 rest C5 A4

        this._bgmInterval = setInterval(() => {
            if (this.ctx.state === 'suspended') return;
            const t = this.ctx.currentTime;
            const bar = beat % 8;
            const sub = beat % 4;

            // Kick (四拍)
            if (sub === 0 || sub === 2) {
                const kick = this.ctx.createOscillator();
                const kg = this.ctx.createGain();
                kick.frequency.setValueAtTime(160, t);
                kick.frequency.exponentialRampToValueAtTime(35, t + 0.08);
                kg.gain.setValueAtTime(0.35, t);
                kg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
                kick.connect(kg).connect(this.bgmGain);
                kick.start(t);
                kick.stop(t + 0.12);
            }

            // Snare (2拍4拍)
            if (sub === 1 || sub === 3) {
                this._bgmNoise(0.12, 0.1, 3000, 'highpass');
                const snare = this.ctx.createOscillator();
                const sg = this.ctx.createGain();
                snare.type = 'triangle';
                snare.frequency.setValueAtTime(200, t);
                snare.frequency.exponentialRampToValueAtTime(100, t + 0.05);
                sg.gain.setValueAtTime(0.15, t);
                sg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
                snare.connect(sg).connect(this.bgmGain);
                snare.start(t);
                snare.stop(t + 0.08);
            }

            // Hi-hat (每拍)
            this._bgmNoise(0.04, 0.04, 8000, 'highpass');

            // 低音线
            const bassF = bassLine[bar];
            if (bassF > 0) {
                const bass = this.ctx.createOscillator();
                const bg = this.ctx.createGain();
                bass.type = 'sawtooth';
                bass.frequency.value = bassF;
                bg.gain.setValueAtTime(0.12, t);
                bg.gain.exponentialRampToValueAtTime(0.001, t + bt * 0.7);
                const lpf = this.ctx.createBiquadFilter();
                lpf.type = 'lowpass';
                lpf.frequency.value = 300;
                bass.connect(lpf).connect(bg).connect(this.bgmGain);
                bass.start(t);
                bass.stop(t + bt * 0.7);
            }

            // 旋律（8分音符pattern，部分静音）
            const melF = melody[bar];
            if (melF > 0 && sub % 2 === 0) {
                const mel = this.ctx.createOscillator();
                const mg = this.ctx.createGain();
                mel.type = 'square';
                mel.frequency.value = melF;
                mg.gain.setValueAtTime(0.06, t);
                mg.gain.exponentialRampToValueAtTime(0.001, t + bt * 0.5);
                const mlp = this.ctx.createBiquadFilter();
                mlp.type = 'lowpass';
                mlp.frequency.value = 1500;
                mel.connect(mlp).connect(mg).connect(this.bgmGain);
                mel.start(t);
                mel.stop(t + bt * 0.5);
            }

            beat++;
        }, bt * 1000);
    }

    stopBGM() {
        if (this._bgmInterval) {
            clearInterval(this._bgmInterval);
            this._bgmInterval = null;
        }
    }

    // === 工具方法 ===

    _noise(volume, duration) {
        this._filteredNoise(volume, duration, 0, 'none');
    }

    // 创建失真效果器
    _makeDistortion(amount) {
        const ws = this.ctx.createWaveShaper();
        const samples = 44100;
        const curve = new Float32Array(samples);
        const deg = Math.PI / 180;
        for (let i = 0; i < samples; i++) {
            const x = (i * 2) / samples - 1;
            curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
        }
        ws.curve = curve;
        ws.oversample = '2x';
        return ws;
    }

    _filteredNoise(volume, duration, freq, type, delay = 0) {
        const t = this.ctx.currentTime + delay;
        const len = Math.max(0.01, duration);
        const bufSize = Math.floor(this.ctx.sampleRate * len);
        const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(volume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len);
        if (type !== 'none' && freq > 0) {
            const flt = this.ctx.createBiquadFilter();
            flt.type = type;
            flt.frequency.value = freq;
            flt.Q.value = type === 'bandpass' ? 1 : 0.7;
            src.connect(flt).connect(g).connect(this.sfxGain);
        } else {
            src.connect(g).connect(this.sfxGain);
        }
        src.start(t);
    }

    _bgmNoise(volume, duration, freq, type) {
        const t = this.ctx.currentTime;
        const len = Math.max(0.01, duration);
        const bufSize = Math.floor(this.ctx.sampleRate * len);
        const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = type;
        flt.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(volume, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + len);
        src.connect(flt).connect(g).connect(this.bgmGain);
        src.start(t);
    }
}
