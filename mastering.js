// Mastering Chain - Audio protection with EQ, Compressor, and Limiter
class MasteringChain {
    constructor(audioContext) {
        this.audioContext = audioContext;

        // Nodes
        this.inputGain = null;      // Input gain stage
        this.highPassFilter = null; // Remove sub-bass rumble
        this.lowShelfEQ = null;     // Bass EQ
        this.highShelfEQ = null;    // Treble EQ
        this.compressor = null;     // Dynamic compression
        this.limiter = null;        // Brick-wall limiter
        this.outputGain = null;     // Final output level

        // Analyser for metering
        this.analyser = null;
    }

    init() {
        const ctx = this.audioContext;

        // Input gain (for overall level control)
        this.inputGain = ctx.createGain();
        this.inputGain.gain.value = 0.8;

        // High-pass filter at 30Hz to remove sub-bass rumble
        this.highPassFilter = ctx.createBiquadFilter();
        this.highPassFilter.type = 'highpass';
        this.highPassFilter.frequency.value = 30;
        this.highPassFilter.Q.value = 0.7;

        // Low shelf EQ for bass control (+/- boost)
        this.lowShelfEQ = ctx.createBiquadFilter();
        this.lowShelfEQ.type = 'lowshelf';
        this.lowShelfEQ.frequency.value = 200;
        this.lowShelfEQ.gain.value = 0; // Neutral

        // High shelf EQ for treble control
        this.highShelfEQ = ctx.createBiquadFilter();
        this.highShelfEQ.type = 'highshelf';
        this.highShelfEQ.frequency.value = 8000;
        this.highShelfEQ.gain.value = 0; // Neutral

        // Compressor - tame peaks and add consistency
        this.compressor = ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -18;  // Start compressing at -18dB
        this.compressor.knee.value = 6;         // Soft knee
        this.compressor.ratio.value = 4;        // 4:1 compression ratio
        this.compressor.attack.value = 0.003;   // 3ms attack
        this.compressor.release.value = 0.15;   // 150ms release

        // Limiter (brick-wall) - prevent any signal over -1dB
        // Uses a compressor with extreme settings to act as limiter
        this.limiter = ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -3;      // Limit at -3dB (safe headroom)
        this.limiter.knee.value = 0;            // Hard knee for brick-wall effect
        this.limiter.ratio.value = 20;          // Near-infinite ratio
        this.limiter.attack.value = 0.001;      // 1ms - fast attack to catch transients
        this.limiter.release.value = 0.05;      // 50ms release

        // Output gain (final level adjustment)
        this.outputGain = ctx.createGain();
        this.outputGain.gain.value = 0.9; // Slight reduction for safety

        // Analyser for visualization/metering
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 256;

        // Chain: input -> HP -> lowEQ -> highEQ -> compressor -> limiter -> output -> analyser -> destination
        this.inputGain.connect(this.highPassFilter);
        this.highPassFilter.connect(this.lowShelfEQ);
        this.lowShelfEQ.connect(this.highShelfEQ);
        this.highShelfEQ.connect(this.compressor);
        this.compressor.connect(this.limiter);
        this.limiter.connect(this.outputGain);
        this.outputGain.connect(this.analyser);
        this.analyser.connect(this.audioContext.destination);

        console.log('Mastering chain initialized with speaker protection');
    }

    // Get input node for connecting audio sources
    getInput() {
        return this.inputGain;
    }

    // Get analyser for visualization
    getAnalyser() {
        return this.analyser;
    }

    // Set master volume (0-1)
    setMasterVolume(volume) {
        this.outputGain.gain.setTargetAtTime(
            Math.max(0, Math.min(1, volume)),
            this.audioContext.currentTime,
            0.01
        );
    }

    // Set input gain (0-2)
    setInputGain(gain) {
        this.inputGain.gain.setTargetAtTime(
            Math.max(0, Math.min(2, gain)),
            this.audioContext.currentTime,
            0.01
        );
    }

    // Set bass EQ (-12 to +12 dB)
    setBassEQ(gainDB) {
        this.lowShelfEQ.gain.value = Math.max(-12, Math.min(12, gainDB));
    }

    // Set treble EQ (-12 to +12 dB)
    setTrebleEQ(gainDB) {
        this.highShelfEQ.gain.value = Math.max(-12, Math.min(12, gainDB));
    }

    // Set compressor threshold (-40 to 0 dB)
    setCompressorThreshold(thresholdDB) {
        this.compressor.threshold.value = Math.max(-40, Math.min(0, thresholdDB));
    }

    // Set limiter ceiling (-12 to 0 dB)
    setLimiterCeiling(ceilingDB) {
        this.limiter.threshold.value = Math.max(-12, Math.min(0, ceilingDB));
    }

    // Get current compression reduction (for metering)
    getCompressionReduction() {
        return this.compressor.reduction;
    }

    // Get current limiter reduction (for metering)
    getLimiterReduction() {
        return this.limiter.reduction;
    }

    // Bypass mastering (connect input directly to output)
    bypass(shouldBypass) {
        if (shouldBypass) {
            this.inputGain.disconnect();
            this.inputGain.connect(this.outputGain);
        } else {
            this.inputGain.disconnect();
            this.inputGain.connect(this.highPassFilter);
        }
    }
}

export default MasteringChain;
