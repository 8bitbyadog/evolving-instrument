// Beat Engine - Loop and Glitch System
class BeatEngine {
    constructor(audioContext) {
        this.audioContext = audioContext;
        this.sections = new Map(); // section id -> {buffer, source, gainNode, isPlaying, effects}
        this.bpm = 120;
        this.masterGain = null;
        this.currentSection = null;

        // Initialize 8 sections
        for (let i = 0; i < 8; i++) {
            this.sections.set(i, {
                buffer: null,
                source: null,
                gainNode: null,
                isPlaying: false,
                loop: true,
                effects: {
                    stutter: false,
                    reverse: false,
                    pitchShift: 1.0,
                    bitCrush: false
                }
            });
        }
    }

    async init() {
        this.masterGain = this.audioContext.createGain();
        this.masterGain.gain.value = 0.6;
        this.masterGain.connect(this.audioContext.destination);

        // Generate drum samples for each section
        await this.generateDrumSamples();
    }

    // Generate synthetic drum samples
    async generateDrumSamples() {
        const sampleRate = this.audioContext.sampleRate;

        // Section 0: Kick drum
        this.sections.get(0).buffer = this.createKick(sampleRate);

        // Section 1: Snare
        this.sections.get(1).buffer = this.createSnare(sampleRate);

        // Section 2: Hi-hat
        this.sections.get(2).buffer = this.createHiHat(sampleRate);

        // Section 3: Clap
        this.sections.get(3).buffer = this.createClap(sampleRate);

        // Section 4: Tom
        this.sections.get(4).buffer = this.createTom(sampleRate);

        // Section 5: Cymbal
        this.sections.get(5).buffer = this.createCymbal(sampleRate);

        // Section 6: Percussion
        this.sections.get(6).buffer = this.createPerc(sampleRate);

        // Section 7: FX
        this.sections.get(7).buffer = this.createFX(sampleRate);
    }

    // Create kick drum sample
    createKick(sampleRate) {
        const duration = 0.5;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const freq = 150 * Math.exp(-t * 10);
            const env = Math.exp(-t * 8);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env;
        }

        return buffer;
    }

    // Create snare drum sample
    createSnare(sampleRate) {
        const duration = 0.3;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const tone = Math.sin(2 * Math.PI * 200 * t);
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 15);
            data[i] = (tone * 0.3 + noise * 0.7) * env;
        }

        return buffer;
    }

    // Create hi-hat sample
    createHiHat(sampleRate) {
        const duration = 0.1;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 50);
            data[i] = noise * env * 0.5;
        }

        return buffer;
    }

    // Create clap sample
    createClap(sampleRate) {
        const duration = 0.2;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 20) * (1 + Math.sin(t * 200) * 0.5);
            data[i] = noise * env * 0.6;
        }

        return buffer;
    }

    // Create tom sample
    createTom(sampleRate) {
        const duration = 0.4;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const freq = 100 * Math.exp(-t * 5);
            const env = Math.exp(-t * 6);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.8;
        }

        return buffer;
    }

    // Create cymbal sample
    createCymbal(sampleRate) {
        const duration = 0.8;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 3);
            data[i] = noise * env * 0.4;
        }

        return buffer;
    }

    // Create percussion sample
    createPerc(sampleRate) {
        const duration = 0.15;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const freq = 800 + Math.sin(t * 100) * 200;
            const env = Math.exp(-t * 30);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.5;
        }

        return buffer;
    }

    // Create FX sample
    createFX(sampleRate) {
        const duration = 0.6;
        const buffer = this.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < data.length; i++) {
            const t = i / sampleRate;
            const freq = 50 + t * 1000;
            const env = Math.exp(-t * 4);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.6;
        }

        return buffer;
    }

    // Trigger a section
    triggerSection(sectionId) {
        const section = this.sections.get(sectionId);
        if (!section || !section.buffer) return;

        // Stop current source if playing
        if (section.source) {
            section.source.stop();
            section.source = null;
        }

        // Create new source
        const source = this.audioContext.createBufferSource();
        source.buffer = section.buffer;
        source.loop = section.loop;

        // Apply effects
        if (section.effects.reverse) {
            source.buffer = this.reverseBuffer(section.buffer);
        }

        source.playbackRate.value = section.effects.pitchShift;

        // Create gain node
        const gainNode = this.audioContext.createGain();
        gainNode.gain.value = 1.0;

        // Connect
        source.connect(gainNode);
        gainNode.connect(this.masterGain);

        // Start playback
        source.start(0);

        section.source = source;
        section.gainNode = gainNode;
        section.isPlaying = true;

        this.currentSection = sectionId;
    }

    // Stop a section
    stopSection(sectionId) {
        const section = this.sections.get(sectionId);
        if (!section || !section.source) return;

        section.source.stop();
        section.source = null;
        section.isPlaying = false;
    }

    // Toggle section
    toggleSection(sectionId) {
        const section = this.sections.get(sectionId);
        if (!section) return;

        if (section.isPlaying) {
            this.stopSection(sectionId);
        } else {
            this.triggerSection(sectionId);
        }
    }

    // Apply glitch effect
    applyGlitch(sectionId, effectType) {
        const section = this.sections.get(sectionId);
        if (!section) return;

        switch (effectType) {
            case 'stutter':
                section.effects.stutter = !section.effects.stutter;
                break;
            case 'reverse':
                section.effects.reverse = !section.effects.reverse;
                if (section.isPlaying) {
                    this.triggerSection(sectionId); // Restart with effect
                }
                break;
            case 'pitchUp':
                section.effects.pitchShift = Math.min(2.0, section.effects.pitchShift + 0.1);
                if (section.source) {
                    section.source.playbackRate.value = section.effects.pitchShift;
                }
                break;
            case 'pitchDown':
                section.effects.pitchShift = Math.max(0.5, section.effects.pitchShift - 0.1);
                if (section.source) {
                    section.source.playbackRate.value = section.effects.pitchShift;
                }
                break;
        }
    }

    // Reverse audio buffer
    reverseBuffer(buffer) {
        const reversed = this.audioContext.createBuffer(
            buffer.numberOfChannels,
            buffer.length,
            buffer.sampleRate
        );

        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
            const original = buffer.getChannelData(channel);
            const reversedData = reversed.getChannelData(channel);

            for (let i = 0; i < original.length; i++) {
                reversedData[i] = original[original.length - 1 - i];
            }
        }

        return reversed;
    }

    // Set master volume
    setVolume(volume) {
        if (this.masterGain) {
            this.masterGain.gain.value = volume;
        }
    }
}

export default BeatEngine;
