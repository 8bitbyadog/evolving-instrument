// FX Pad - Mouse-controlled effects engine (Koala/Stutter Edit inspired)
class FXPad {
    constructor(audioContext) {
        this.audioContext = audioContext;
        this.canvas = null;
        this.ctx = null;
        this.isActive = false;
        this.currentEffect = 'stutter';
        this.mouseX = 0;
        this.mouseY = 0;
        this.isMouseDown = false;
        this.effectLocked = false;

        // Effect nodes
        this.inputNode = null;
        this.outputNode = null;
        this.effectChain = {};

        // Animation
        this.animationId = null;
        this.particles = [];

        // Available effects
        this.effects = {
            stutter: { name: 'STUTTER', color: '#ff6b35', xParam: 'rate', yParam: 'decay' },
            tapeStop: { name: 'TAPE STOP', color: '#b84dff', xParam: 'speed', yParam: 'duration' },
            filter: { name: 'FILTER', color: '#00d9ff', xParam: 'cutoff', yParam: 'resonance' },
            bitcrush: { name: 'BITCRUSH', color: '#ffd700', xParam: 'bits', yParam: 'rate' },
            repeat: { name: 'REPEAT', color: '#ff3366', xParam: 'length', yParam: 'pitch' },
            gate: { name: 'GATE', color: '#33ff99', xParam: 'rate', yParam: 'depth' },
            reverb: { name: 'REVERB', color: '#9966ff', xParam: 'size', yParam: 'decay' }
        };

        // Stutter state
        this.stutterBuffer = null;
        this.stutterSource = null;
        this.stutterInterval = null;
        this.lastBufferTime = 0;

        // Filter state
        this.filterNode = null;

        // Gate state
        this.gateNode = null;
        this.gateInterval = null;

        // Bitcrush state (using waveshaper for lo-fi effect)
        this.bitcrushNode = null;
    }

    init(canvasElement, inputNode, outputNode) {
        this.canvas = canvasElement;
        this.ctx = this.canvas.getContext('2d');
        this.inputNode = inputNode;
        this.outputNode = outputNode;

        // Setup effect chain
        this.setupEffectChain();

        // Bind events
        this.bindEvents();

        // Start animation
        this.startAnimation();

        // Resize canvas
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    setupEffectChain() {
        // Create filter node (always in chain, bypassed when not active)
        this.filterNode = this.audioContext.createBiquadFilter();
        this.filterNode.type = 'lowpass';
        this.filterNode.frequency.value = 20000;
        this.filterNode.Q.value = 1;

        // Create gain node for gating
        this.gateNode = this.audioContext.createGain();
        this.gateNode.gain.value = 1;

        // Create waveshaper for bitcrush effect
        this.bitcrushNode = this.audioContext.createWaveShaper();
        this.bitcrushNode.curve = this.makeBitcrushCurve(16);

        // Create stutter buffer (1 second)
        const bufferSize = this.audioContext.sampleRate;
        this.stutterBuffer = this.audioContext.createBuffer(2, bufferSize, this.audioContext.sampleRate);

        // Create script processor for buffer capture (for stutter effect)
        this.scriptProcessor = this.audioContext.createScriptProcessor(4096, 2, 2);
        this.scriptProcessor.onaudioprocess = (e) => this.captureBuffer(e);

        // Connect: input -> scriptProcessor -> filter -> gate -> output
        if (this.inputNode) {
            this.inputNode.connect(this.scriptProcessor);
            this.scriptProcessor.connect(this.filterNode);
            this.filterNode.connect(this.gateNode);
            this.gateNode.connect(this.outputNode);
        }
    }

    getInputNode() {
        return this.scriptProcessor;
    }

    captureBuffer(e) {
        // Continuously capture audio into stutter buffer
        const inputL = e.inputBuffer.getChannelData(0);
        const inputR = e.inputBuffer.getChannelData(1);
        const outputL = e.outputBuffer.getChannelData(0);
        const outputR = e.outputBuffer.getChannelData(1);

        // Pass through and capture
        for (let i = 0; i < inputL.length; i++) {
            outputL[i] = inputL[i];
            outputR[i] = inputR[i];

            // Write to circular buffer
            const bufferIndex = (this.lastBufferTime + i) % this.stutterBuffer.length;
            this.stutterBuffer.getChannelData(0)[bufferIndex] = inputL[i];
            this.stutterBuffer.getChannelData(1)[bufferIndex] = inputR[i];
        }
        this.lastBufferTime = (this.lastBufferTime + inputL.length) % this.stutterBuffer.length;
    }

    makeBitcrushCurve(bits) {
        const samples = 44100;
        const curve = new Float32Array(samples);
        const steps = Math.pow(2, bits);

        for (let i = 0; i < samples; i++) {
            const x = (i * 2) / samples - 1;
            curve[i] = Math.round(x * steps) / steps;
        }
        return curve;
    }

    bindEvents() {
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('mouseleave', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.effectLocked = !this.effectLocked;
        });

        // Touch support
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.handleMouseDown({ clientX: touch.clientX, clientY: touch.clientY });
        });
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
        });
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.handleMouseUp(e);
        });
    }

    handleMouseDown(e) {
        this.isMouseDown = true;
        this.updateMousePosition(e);
        this.activateEffect();
    }

    handleMouseMove(e) {
        this.updateMousePosition(e);
        if (this.isMouseDown || this.effectLocked) {
            this.updateEffectParams();
        }
    }

    handleMouseUp(e) {
        this.isMouseDown = false;
        if (!this.effectLocked) {
            this.deactivateEffect();
        }
    }

    updateMousePosition(e) {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseX = (e.clientX - rect.left) / rect.width;
        this.mouseY = 1 - (e.clientY - rect.top) / rect.height; // Invert Y so up = higher values

        // Clamp values
        this.mouseX = Math.max(0, Math.min(1, this.mouseX));
        this.mouseY = Math.max(0, Math.min(1, this.mouseY));
    }

    activateEffect() {
        this.isActive = true;
        this.updateEffectParams();

        // Add particle burst
        this.addParticleBurst();

        switch (this.currentEffect) {
            case 'stutter':
                this.startStutter();
                break;
            case 'gate':
                this.startGate();
                break;
        }
    }

    deactivateEffect() {
        this.isActive = false;

        // Reset effects
        this.filterNode.frequency.value = 20000;
        this.filterNode.Q.value = 1;
        this.gateNode.gain.value = 1;
        this.bitcrushNode.curve = this.makeBitcrushCurve(16);

        this.stopStutter();
        this.stopGate();
    }

    updateEffectParams() {
        const x = this.mouseX;
        const y = this.mouseY;

        switch (this.currentEffect) {
            case 'filter':
                // X = cutoff (200Hz - 20000Hz logarithmic)
                const minFreq = 200;
                const maxFreq = 20000;
                const freq = minFreq * Math.pow(maxFreq / minFreq, x);
                this.filterNode.frequency.setTargetAtTime(freq, this.audioContext.currentTime, 0.01);
                // Y = resonance (1 - 20)
                this.filterNode.Q.setTargetAtTime(1 + y * 19, this.audioContext.currentTime, 0.01);
                break;

            case 'stutter':
                // X = stutter rate, Y = decay are handled in startStutter
                break;

            case 'gate':
                // Handled in startGate
                break;

            case 'bitcrush':
                // X = bit depth (1 - 16)
                const bits = Math.max(1, Math.floor(1 + x * 15));
                this.bitcrushNode.curve = this.makeBitcrushCurve(bits);
                break;

            case 'tapeStop':
                // Simulate with filter + pitch (simplified)
                const tapeFreq = 200 + (1 - x) * 5000;
                this.filterNode.frequency.setTargetAtTime(tapeFreq, this.audioContext.currentTime, 0.01);
                break;
        }
    }

    startStutter() {
        this.stopStutter();

        const updateStutter = () => {
            // X controls rate: 50ms to 500ms
            const rate = 50 + (1 - this.mouseX) * 450;

            if (this.stutterSource) {
                this.stutterSource.stop();
            }

            // Create a small slice of the buffer
            const sliceLength = Math.floor(rate * this.audioContext.sampleRate / 1000);
            const sliceBuffer = this.audioContext.createBuffer(2, sliceLength, this.audioContext.sampleRate);

            // Copy from main buffer
            const startPos = Math.max(0, this.lastBufferTime - sliceLength);
            for (let ch = 0; ch < 2; ch++) {
                const src = this.stutterBuffer.getChannelData(ch);
                const dst = sliceBuffer.getChannelData(ch);
                for (let i = 0; i < sliceLength; i++) {
                    dst[i] = src[(startPos + i) % this.stutterBuffer.length];
                }
            }

            this.stutterInterval = setTimeout(() => {
                if (this.isActive && this.currentEffect === 'stutter') {
                    updateStutter();
                }
            }, rate);
        };

        updateStutter();
    }

    stopStutter() {
        if (this.stutterInterval) {
            clearTimeout(this.stutterInterval);
            this.stutterInterval = null;
        }
        if (this.stutterSource) {
            this.stutterSource.stop();
            this.stutterSource = null;
        }
    }

    startGate() {
        this.stopGate();

        const updateGate = () => {
            // X controls rate: 50ms to 300ms
            const rate = 50 + (1 - this.mouseX) * 250;
            // Y controls depth: 0 to 1
            const depth = 1 - this.mouseY;

            const now = this.audioContext.currentTime;
            const halfRate = rate / 2000;

            // Create rhythmic gating
            this.gateNode.gain.setValueAtTime(1, now);
            this.gateNode.gain.setValueAtTime(depth, now + halfRate);

            this.gateInterval = setTimeout(() => {
                if (this.isActive && this.currentEffect === 'gate') {
                    updateGate();
                }
            }, rate);
        };

        updateGate();
    }

    stopGate() {
        if (this.gateInterval) {
            clearTimeout(this.gateInterval);
            this.gateInterval = null;
        }
        this.gateNode.gain.value = 1;
    }

    setEffect(effectName) {
        if (this.effects[effectName]) {
            this.deactivateEffect();
            this.currentEffect = effectName;
        }
    }

    resizeCanvas() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        // Use fallback dimensions if container has no size yet
        const width = rect.width > 0 ? rect.width : 300;
        const height = rect.height > 0 ? rect.height : 180;

        this.canvas.width = width;
        this.canvas.height = height;

        // Retry resize shortly if dimensions were zero
        if (rect.width === 0 || rect.height === 0) {
            setTimeout(() => this.resizeCanvas(), 100);
        }
    }

    addParticleBurst() {
        const effect = this.effects[this.currentEffect];
        for (let i = 0; i < 15; i++) {
            this.particles.push({
                x: this.mouseX * this.canvas.width,
                y: (1 - this.mouseY) * this.canvas.height,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                life: 1,
                color: effect.color,
                size: 3 + Math.random() * 5
            });
        }
    }

    startAnimation() {
        const animate = () => {
            this.render();
            this.animationId = requestAnimationFrame(animate);
        };
        animate();
    }

    render() {
        const { ctx, canvas } = this;
        const effect = this.effects[this.currentEffect];

        // Clear with fade effect
        ctx.fillStyle = 'rgba(10, 14, 26, 0.15)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw grid
        ctx.strokeStyle = 'rgba(0, 217, 255, 0.1)';
        ctx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // Draw axis labels
        ctx.font = '12px Rajdhani';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fillText(effect.xParam.toUpperCase() + ' →', 10, canvas.height - 10);
        ctx.save();
        ctx.translate(15, canvas.height - 30);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(effect.yParam.toUpperCase() + ' →', 0, 0);
        ctx.restore();

        // Draw crosshair at mouse position
        if (this.isActive || this.effectLocked) {
            const posX = this.mouseX * canvas.width;
            const posY = (1 - this.mouseY) * canvas.height;

            // Glow effect
            const gradient = ctx.createRadialGradient(posX, posY, 0, posX, posY, 80);
            gradient.addColorStop(0, effect.color + '40');
            gradient.addColorStop(1, 'transparent');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Crosshair lines
            ctx.strokeStyle = effect.color;
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);

            ctx.beginPath();
            ctx.moveTo(posX, 0);
            ctx.lineTo(posX, canvas.height);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(0, posY);
            ctx.lineTo(canvas.width, posY);
            ctx.stroke();

            ctx.setLineDash([]);

            // Center circle
            ctx.beginPath();
            ctx.arc(posX, posY, 15 + Math.sin(Date.now() / 100) * 5, 0, Math.PI * 2);
            ctx.strokeStyle = effect.color;
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(posX, posY, 8, 0, Math.PI * 2);
            ctx.fillStyle = effect.color;
            ctx.fill();
        }

        // Update and draw particles
        this.particles = this.particles.filter(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.02;
            p.vx *= 0.98;
            p.vy *= 0.98;

            if (p.life > 0) {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
                ctx.fillStyle = p.color + Math.floor(p.life * 255).toString(16).padStart(2, '0');
                ctx.fill();
                return true;
            }
            return false;
        });

        // Draw current effect name
        ctx.font = 'bold 24px Orbitron';
        ctx.fillStyle = effect.color;
        ctx.textAlign = 'center';
        ctx.fillText(effect.name, canvas.width / 2, 35);

        // Draw lock indicator
        if (this.effectLocked) {
            ctx.font = '14px Rajdhani';
            ctx.fillStyle = '#ffd700';
            ctx.fillText('🔒 LOCKED (Right-click to unlock)', canvas.width / 2, 55);
        }

        // Draw parameter values
        if (this.isActive || this.effectLocked) {
            ctx.font = '16px Rajdhani';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.textAlign = 'right';
            ctx.fillText(`${effect.xParam}: ${Math.floor(this.mouseX * 100)}%`, canvas.width - 15, 30);
            ctx.fillText(`${effect.yParam}: ${Math.floor(this.mouseY * 100)}%`, canvas.width - 15, 50);
        }

        ctx.textAlign = 'left';
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        this.stopStutter();
        this.stopGate();
    }
}

export default FXPad;
