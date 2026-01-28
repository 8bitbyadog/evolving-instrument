// Audio-Reactive Visualizer with Multiple Modes
class Visualizer {
    constructor(audioContext) {
        this.audioContext = audioContext;
        this.analyser = null;
        this.canvas = null;
        this.ctx = null;
        this.animationId = null;

        // Frequency data
        this.frequencyData = null;
        this.timeDomainData = null;

        // Visualization mode
        this.mode = 'bars'; // bars, waveform, circular, particles, geometry
        this.modes = ['bars', 'waveform', 'circular', 'particles', 'geometry'];
        this.modeIndex = 0;

        // Colors
        this.colors = {
            bass: '#ff6b35',
            mid: '#b84dff',
            high: '#00d9ff',
            accent: '#ffd700'
        };

        // Particles for particle mode
        this.particles = [];
        this.maxParticles = 100;

        // Geometry for geometry mode
        this.shapes = [];
        this.rotation = 0;

        // Smoothing for reactive elements
        this.smoothBass = 0;
        this.smoothMid = 0;
        this.smoothHigh = 0;
        this.smoothOverall = 0;
    }

    init(canvasElement, inputNode) {
        this.canvas = canvasElement;
        this.ctx = this.canvas.getContext('2d');

        // Create analyser node
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.8;

        // Connect input to analyser
        if (inputNode) {
            inputNode.connect(this.analyser);
        }

        // Create data arrays
        this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeDomainData = new Uint8Array(this.analyser.frequencyBinCount);

        // Initialize geometry shapes
        this.initShapes();

        // Start animation
        this.startAnimation();

        // Handle resize
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());

        // Click to change mode
        this.canvas.addEventListener('click', () => this.nextMode());
    }

    initShapes() {
        // Create geometric shapes that will react to audio
        for (let i = 0; i < 8; i++) {
            this.shapes.push({
                sides: 3 + Math.floor(Math.random() * 5), // 3-7 sides
                radius: 30 + Math.random() * 50,
                angle: (i / 8) * Math.PI * 2,
                rotationSpeed: (Math.random() - 0.5) * 0.02,
                color: Object.values(this.colors)[i % 4]
            });
        }
    }

    resizeCanvas() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        // Use fallback dimensions if container has no size yet
        const width = rect.width > 0 ? rect.width : 800;
        const height = rect.height > 0 ? rect.height : 180;

        this.canvas.width = width;
        this.canvas.height = height;

        // Retry resize shortly if dimensions were zero
        if (rect.width === 0 || rect.height === 0) {
            setTimeout(() => this.resizeCanvas(), 100);
        }
    }

    connectInput(inputNode) {
        if (inputNode && this.analyser) {
            inputNode.connect(this.analyser);
        }
    }

    nextMode() {
        this.modeIndex = (this.modeIndex + 1) % this.modes.length;
        this.mode = this.modes[this.modeIndex];
    }

    setMode(mode) {
        if (this.modes.includes(mode)) {
            this.mode = mode;
            this.modeIndex = this.modes.indexOf(mode);
        }
    }

    startAnimation() {
        const animate = () => {
            this.update();
            this.render();
            this.animationId = requestAnimationFrame(animate);
        };
        animate();
    }

    update() {
        // Get frequency data
        this.analyser.getByteFrequencyData(this.frequencyData);
        this.analyser.getByteTimeDomainData(this.timeDomainData);

        // Calculate frequency band averages
        const binCount = this.frequencyData.length;
        const bassEnd = Math.floor(binCount * 0.1);
        const midEnd = Math.floor(binCount * 0.4);

        let bassSum = 0, midSum = 0, highSum = 0;

        for (let i = 0; i < binCount; i++) {
            if (i < bassEnd) {
                bassSum += this.frequencyData[i];
            } else if (i < midEnd) {
                midSum += this.frequencyData[i];
            } else {
                highSum += this.frequencyData[i];
            }
        }

        const bass = bassSum / bassEnd / 255;
        const mid = midSum / (midEnd - bassEnd) / 255;
        const high = highSum / (binCount - midEnd) / 255;
        const overall = (bass + mid + high) / 3;

        // Smooth values
        const smoothing = 0.3;
        this.smoothBass = this.smoothBass * (1 - smoothing) + bass * smoothing;
        this.smoothMid = this.smoothMid * (1 - smoothing) + mid * smoothing;
        this.smoothHigh = this.smoothHigh * (1 - smoothing) + high * smoothing;
        this.smoothOverall = this.smoothOverall * (1 - smoothing) + overall * smoothing;

        // Update particles
        if (this.mode === 'particles') {
            this.updateParticles();
        }

        // Update rotation for geometry
        this.rotation += 0.005 + this.smoothBass * 0.02;
    }

    updateParticles() {
        // Spawn new particles based on audio
        if (this.smoothBass > 0.3 && this.particles.length < this.maxParticles) {
            const count = Math.floor(this.smoothBass * 5);
            for (let i = 0; i < count; i++) {
                this.spawnParticle();
            }
        }

        // Update existing particles
        this.particles = this.particles.filter(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1; // gravity
            p.life -= 0.015;
            p.size *= 0.99;
            return p.life > 0;
        });
    }

    spawnParticle() {
        const centerX = this.canvas.width / 2;
        const centerY = this.canvas.height / 2;
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + this.smoothBass * 8;

        this.particles.push({
            x: centerX,
            y: centerY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 3,
            size: 5 + Math.random() * 10,
            life: 1,
            color: this.smoothBass > 0.5 ? this.colors.bass :
                this.smoothMid > 0.5 ? this.colors.mid : this.colors.high
        });
    }

    render() {
        const { ctx, canvas } = this;

        // Clear with fade for trail effect
        ctx.fillStyle = `rgba(10, 14, 26, ${this.mode === 'particles' ? 0.1 : 0.2})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw based on mode
        switch (this.mode) {
            case 'bars':
                this.renderBars();
                break;
            case 'waveform':
                this.renderWaveform();
                break;
            case 'circular':
                this.renderCircular();
                break;
            case 'particles':
                this.renderParticles();
                break;
            case 'geometry':
                this.renderGeometry();
                break;
        }

        // Draw mode indicator
        this.renderModeIndicator();
    }

    renderBars() {
        const { ctx, canvas, frequencyData } = this;
        const barCount = 64;
        const barWidth = canvas.width / barCount;
        const maxHeight = canvas.height * 0.8;

        for (let i = 0; i < barCount; i++) {
            const dataIndex = Math.floor(i * frequencyData.length / barCount);
            const value = frequencyData[dataIndex] / 255;
            const height = value * maxHeight;

            // Color based on frequency range
            let color;
            if (i < barCount * 0.2) {
                color = this.colors.bass;
            } else if (i < barCount * 0.6) {
                color = this.colors.mid;
            } else {
                color = this.colors.high;
            }

            // Glow effect
            const glowIntensity = value * 0.5;
            ctx.shadowColor = color;
            ctx.shadowBlur = 15 * glowIntensity;

            // Draw bar
            const gradient = ctx.createLinearGradient(0, canvas.height - height, 0, canvas.height);
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, color + '40');

            ctx.fillStyle = gradient;
            ctx.fillRect(
                i * barWidth + 1,
                canvas.height - height,
                barWidth - 2,
                height
            );
        }

        ctx.shadowBlur = 0;
    }

    renderWaveform() {
        const { ctx, canvas, timeDomainData } = this;
        const centerY = canvas.height / 2;
        const amplitude = canvas.height * 0.4;

        // Draw filled waveform
        ctx.beginPath();
        ctx.moveTo(0, centerY);

        for (let i = 0; i < timeDomainData.length; i++) {
            const x = (i / timeDomainData.length) * canvas.width;
            const value = (timeDomainData[i] - 128) / 128;
            const y = centerY + value * amplitude;
            ctx.lineTo(x, y);
        }

        // Complete the shape
        ctx.lineTo(canvas.width, centerY);

        // Gradient fill
        const gradient = ctx.createLinearGradient(0, centerY - amplitude, 0, centerY + amplitude);
        gradient.addColorStop(0, this.colors.high + '60');
        gradient.addColorStop(0.5, this.colors.mid + '80');
        gradient.addColorStop(1, this.colors.bass + '60');

        ctx.fillStyle = gradient;
        ctx.fill();

        // Draw line on top
        ctx.beginPath();
        ctx.moveTo(0, centerY);

        for (let i = 0; i < timeDomainData.length; i++) {
            const x = (i / timeDomainData.length) * canvas.width;
            const value = (timeDomainData[i] - 128) / 128;
            const y = centerY + value * amplitude;
            ctx.lineTo(x, y);
        }

        ctx.strokeStyle = this.colors.accent;
        ctx.lineWidth = 2;
        ctx.shadowColor = this.colors.accent;
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    renderCircular() {
        const { ctx, canvas, frequencyData } = this;
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const baseRadius = Math.min(canvas.width, canvas.height) * 0.25;
        const maxExtension = baseRadius * 0.8;

        const segments = 128;

        // Draw inner glow
        const glowRadius = baseRadius * (1 + this.smoothBass * 0.3);
        const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, glowRadius);
        gradient.addColorStop(0, this.colors.mid + '40');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw frequency ring
        ctx.beginPath();

        for (let i = 0; i <= segments; i++) {
            const angle = (i / segments) * Math.PI * 2 - Math.PI / 2;
            const dataIndex = Math.floor(i * frequencyData.length / segments) % frequencyData.length;
            const value = frequencyData[dataIndex] / 255;
            const radius = baseRadius + value * maxExtension;

            const x = centerX + Math.cos(angle) * radius;
            const y = centerY + Math.sin(angle) * radius;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }

        ctx.closePath();

        // Fill with gradient
        const fillGradient = ctx.createRadialGradient(centerX, centerY, baseRadius, centerX, centerY, baseRadius + maxExtension);
        fillGradient.addColorStop(0, this.colors.bass + '60');
        fillGradient.addColorStop(0.5, this.colors.mid + '40');
        fillGradient.addColorStop(1, this.colors.high + '20');
        ctx.fillStyle = fillGradient;
        ctx.fill();

        // Stroke
        ctx.strokeStyle = this.colors.accent;
        ctx.lineWidth = 2;
        ctx.shadowColor = this.colors.accent;
        ctx.shadowBlur = 15;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Inner circle
        ctx.beginPath();
        ctx.arc(centerX, centerY, baseRadius * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = this.colors.accent + '40';
        ctx.fill();
    }

    renderParticles() {
        const { ctx, canvas } = this;

        // Draw center glow based on bass
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const glowSize = 50 + this.smoothBass * 100;

        const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, glowSize);
        gradient.addColorStop(0, this.colors.bass + '60');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw particles
        for (const p of this.particles) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);

            const alpha = Math.floor(p.life * 255).toString(16).padStart(2, '0');
            ctx.fillStyle = p.color + alpha;
            ctx.fill();

            // Add glow
            ctx.shadowColor = p.color;
            ctx.shadowBlur = p.size * 2;
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }

    renderGeometry() {
        const { ctx, canvas, shapes } = this;
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;

        // Background glow
        const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 200);
        gradient.addColorStop(0, this.colors.mid + '30');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw shapes
        for (const shape of shapes) {
            const reactiveRadius = shape.radius * (1 + this.smoothBass * 0.5);
            const orbitRadius = 80 + this.smoothMid * 50;

            const shapeX = centerX + Math.cos(shape.angle + this.rotation) * orbitRadius;
            const shapeY = centerY + Math.sin(shape.angle + this.rotation) * orbitRadius;

            // Update shape rotation
            shape.angle += shape.rotationSpeed;

            this.drawPolygon(shapeX, shapeY, shape.sides, reactiveRadius, shape.color);
        }

        // Center shape (reacts to overall level)
        const centerRadius = 40 + this.smoothOverall * 30;
        this.drawPolygon(centerX, centerY, 6, centerRadius, this.colors.accent);
    }

    drawPolygon(x, y, sides, radius, color) {
        const { ctx } = this;

        ctx.beginPath();
        for (let i = 0; i <= sides; i++) {
            const angle = (i / sides) * Math.PI * 2 - Math.PI / 2 + this.rotation;
            const px = x + Math.cos(angle) * radius;
            const py = y + Math.sin(angle) * radius;

            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        ctx.closePath();

        // Fill with transparency
        ctx.fillStyle = color + '40';
        ctx.fill();

        // Stroke with glow
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.shadowColor = color;
        ctx.shadowBlur = 15;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    renderModeIndicator() {
        const { ctx, canvas } = this;

        ctx.font = '12px Orbitron';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.textAlign = 'center';
        ctx.fillText(`[ ${this.mode.toUpperCase()} ] Click to change`, canvas.width / 2, canvas.height - 15);
        ctx.textAlign = 'left';
    }

    getAnalyserNode() {
        return this.analyser;
    }

    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }
}

export default Visualizer;
