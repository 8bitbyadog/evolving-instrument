// Clip Launcher - Ableton-style clip grid with scene triggering
class ClipLauncher {
    constructor(audioContext, bpm = 120) {
        this.audioContext = audioContext;
        this.bpm = bpm;
        this.isPlaying = false;
        this.currentBeat = 0;
        this.schedulerInterval = null;

        // Grid dimensions
        this.numTracks = 4;
        this.numScenes = 4;

        // Track definitions
        this.tracks = [
            { name: 'DRUMS', color: '#ff6b35', muted: false, solo: false },
            { name: 'BASS', color: '#00d9ff', muted: false, solo: false },
            { name: 'SYNTH', color: '#b84dff', muted: false, solo: false },
            { name: 'FX', color: '#ffd700', muted: false, solo: false }
        ];

        // Clip grid: [track][scene]
        this.clips = [];

        // Active audio sources per track (separate from clip data)
        this.activeSources = new Array(this.numTracks).fill(null);

        // Master gain for each track
        this.trackGains = [];
        this.masterGain = null;

        // Pattern length in steps (16th notes)
        this.patternLength = 16;

        // Currently playing clips per track
        this.activeClips = new Array(this.numTracks).fill(-1);
        this.queuedClips = new Array(this.numTracks).fill(-1);

        // Beat visualization callback
        this.onBeatCallback = null;

        // DOM elements
        this.container = null;
    }

    async init() {
        // Create master gain - reduced to prevent clipping
        this.masterGain = this.audioContext.createGain();
        this.masterGain.gain.value = 0.4; // Reduced from 0.7
        // Don't connect to destination yet - let app.js route through mastering

        // Create track gains - reduced per-track volume
        for (let t = 0; t < this.numTracks; t++) {
            const gain = this.audioContext.createGain();
            gain.gain.value = 0.6; // Reduced from 1.0
            gain.connect(this.masterGain);
            this.trackGains.push(gain);
        }

        // Generate clips
        await this.generateClips();
    }

    async generateClips() {
        const sampleRate = this.audioContext.sampleRate;

        // Drum patterns for track 0
        const drumPatterns = [
            { name: 'KICK+SN', pattern: this.createDrumPattern('kick-snare') },
            { name: 'KICK+HH', pattern: this.createDrumPattern('kick-hihat') },
            { name: 'FULL', pattern: this.createDrumPattern('full') },
            { name: 'HALF', pattern: this.createDrumPattern('half-time') }
        ];

        // Bass patterns for track 1
        const bassPatterns = [
            { name: 'BASS 1', pattern: this.createBassPattern(1) },
            { name: 'BASS 2', pattern: this.createBassPattern(2) },
            { name: 'BASS 3', pattern: this.createBassPattern(3) },
            { name: 'SUB', pattern: this.createBassPattern(4) }
        ];

        // Synth patterns for track 2
        const synthPatterns = [
            { name: 'PAD', pattern: this.createSynthPattern('pad') },
            { name: 'ARP', pattern: this.createSynthPattern('arp') },
            { name: 'LEAD', pattern: this.createSynthPattern('lead') },
            { name: 'CHORD', pattern: this.createSynthPattern('chord') }
        ];

        // FX patterns for track 3
        const fxPatterns = [
            { name: 'RISER', pattern: this.createFXPattern('riser') },
            { name: 'IMPACT', pattern: this.createFXPattern('impact') },
            { name: 'SWEEP', pattern: this.createFXPattern('sweep') },
            { name: 'NOISE', pattern: this.createFXPattern('noise') }
        ];

        // Store all clips
        this.clips = [drumPatterns, bassPatterns, synthPatterns, fxPatterns];
    }

    // Create drum pattern
    createDrumPattern(type) {
        // 16-step pattern, each step has: kick, snare, hihat, perc
        const pattern = {
            steps: new Array(16).fill(null).map(() => ({
                kick: false,
                snare: false,
                hihat: false,
                perc: false
            })),
            buffer: null
        };

        switch (type) {
            case 'kick-snare':
                pattern.steps[0].kick = true;
                pattern.steps[4].snare = true;
                pattern.steps[8].kick = true;
                pattern.steps[12].snare = true;
                break;
            case 'kick-hihat':
                pattern.steps[0].kick = true;
                pattern.steps[2].hihat = true;
                pattern.steps[4].hihat = true;
                pattern.steps[6].hihat = true;
                pattern.steps[8].kick = true;
                pattern.steps[10].hihat = true;
                pattern.steps[12].hihat = true;
                pattern.steps[14].hihat = true;
                break;
            case 'full':
                pattern.steps[0].kick = true;
                pattern.steps[4].snare = true;
                pattern.steps[8].kick = true;
                pattern.steps[10].kick = true;
                pattern.steps[12].snare = true;
                for (let i = 0; i < 16; i += 2) {
                    pattern.steps[i].hihat = true;
                }
                break;
            case 'half-time':
                pattern.steps[0].kick = true;
                pattern.steps[6].snare = true;
                pattern.steps[8].kick = true;
                pattern.steps[14].snare = true;
                pattern.steps[4].hihat = true;
                pattern.steps[12].hihat = true;
                break;
        }

        // Pre-render pattern to audio buffer
        pattern.buffer = this.renderDrumPattern(pattern);
        return pattern;
    }

    renderDrumPattern(pattern) {
        const sampleRate = this.audioContext.sampleRate;
        const stepDuration = (60 / this.bpm) / 4; // 16th note duration
        const patternDuration = stepDuration * 16;
        const bufferLength = Math.floor(patternDuration * sampleRate);

        const buffer = this.audioContext.createBuffer(2, bufferLength, sampleRate);
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);

        const drumSounds = {
            kick: this.generateKick(sampleRate),
            snare: this.generateSnare(sampleRate),
            hihat: this.generateHihat(sampleRate),
            perc: this.generatePerc(sampleRate)
        };

        for (let step = 0; step < 16; step++) {
            const stepStart = Math.floor(step * stepDuration * sampleRate);
            const stepData = pattern.steps[step];

            for (const [drum, active] of Object.entries(stepData)) {
                if (active && drumSounds[drum]) {
                    const sound = drumSounds[drum];
                    for (let i = 0; i < sound.length && stepStart + i < bufferLength; i++) {
                        left[stepStart + i] += sound[i] * 0.5;
                        right[stepStart + i] += sound[i] * 0.5;
                    }
                }
            }
        }

        return buffer;
    }

    generateKick(sampleRate) {
        const duration = 0.3;
        const samples = Math.floor(duration * sampleRate);
        const data = new Float32Array(samples);

        for (let i = 0; i < samples; i++) {
            const t = i / sampleRate;
            const freq = 150 * Math.exp(-t * 15);
            const env = Math.exp(-t * 8);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env;
        }
        return data;
    }

    generateSnare(sampleRate) {
        const duration = 0.2;
        const samples = Math.floor(duration * sampleRate);
        const data = new Float32Array(samples);

        for (let i = 0; i < samples; i++) {
            const t = i / sampleRate;
            const tone = Math.sin(2 * Math.PI * 200 * t);
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 20);
            data[i] = (tone * 0.3 + noise * 0.7) * env;
        }
        return data;
    }

    generateHihat(sampleRate) {
        const duration = 0.08;
        const samples = Math.floor(duration * sampleRate);
        const data = new Float32Array(samples);

        for (let i = 0; i < samples; i++) {
            const t = i / sampleRate;
            const noise = Math.random() * 2 - 1;
            const env = Math.exp(-t * 60);
            data[i] = noise * env * 0.4;
        }
        return data;
    }

    generatePerc(sampleRate) {
        const duration = 0.1;
        const samples = Math.floor(duration * sampleRate);
        const data = new Float32Array(samples);

        for (let i = 0; i < samples; i++) {
            const t = i / sampleRate;
            const freq = 800 + Math.sin(t * 100) * 200;
            const env = Math.exp(-t * 40);
            data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.5;
        }
        return data;
    }

    // Create bass pattern
    createBassPattern(variation) {
        const sampleRate = this.audioContext.sampleRate;
        const stepDuration = (60 / this.bpm) / 4;
        const patternDuration = stepDuration * 16;
        const bufferLength = Math.floor(patternDuration * sampleRate);

        const buffer = this.audioContext.createBuffer(2, bufferLength, sampleRate);
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);

        // Base frequency (C2 = 65.41 Hz)
        const baseFreq = 65.41;
        const notes = [0, 0, 7, 5]; // Root, root, fifth, fourth (in semitones)

        for (let step = 0; step < 16; step++) {
            const stepStart = Math.floor(step * stepDuration * sampleRate);
            const stepEnd = Math.floor((step + 1) * stepDuration * sampleRate);

            // Different patterns based on variation
            let playNote = false;
            let noteIndex = 0;

            switch (variation) {
                case 1: // Steady eighths
                    playNote = step % 2 === 0;
                    noteIndex = Math.floor(step / 4) % notes.length;
                    break;
                case 2: // Syncopated
                    playNote = [0, 3, 6, 8, 11, 14].includes(step);
                    noteIndex = step < 8 ? 0 : 2;
                    break;
                case 3: // Walking
                    playNote = step % 4 === 0;
                    noteIndex = step / 4;
                    break;
                case 4: // Sub (long notes)
                    playNote = step === 0 || step === 8;
                    noteIndex = step === 0 ? 0 : 2;
                    break;
            }

            if (playNote) {
                const freq = baseFreq * Math.pow(2, notes[noteIndex % notes.length] / 12);
                const noteDuration = variation === 4 ? stepDuration * 4 : stepDuration * 0.8;

                for (let i = stepStart; i < stepEnd && i < bufferLength; i++) {
                    const t = (i - stepStart) / sampleRate;
                    if (t > noteDuration) break;

                    const env = Math.exp(-t * 3);
                    const sample = Math.sin(2 * Math.PI * freq * t) * env * 0.6;
                    left[i] += sample;
                    right[i] += sample;
                }
            }
        }

        return { buffer, steps: null };
    }

    // Create synth pattern
    createSynthPattern(type) {
        const sampleRate = this.audioContext.sampleRate;
        const stepDuration = (60 / this.bpm) / 4;
        const patternDuration = stepDuration * 16;
        const bufferLength = Math.floor(patternDuration * sampleRate);

        const buffer = this.audioContext.createBuffer(2, bufferLength, sampleRate);
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);

        const baseFreq = 261.63; // C4

        switch (type) {
            case 'pad':
                // Long sustained chord
                const chordFreqs = [baseFreq, baseFreq * 1.25, baseFreq * 1.5]; // Major triad
                for (let i = 0; i < bufferLength; i++) {
                    const t = i / sampleRate;
                    let sample = 0;
                    for (const freq of chordFreqs) {
                        sample += Math.sin(2 * Math.PI * freq * t) * 0.2;
                    }
                    // Slow fade in/out
                    const env = Math.min(t * 2, 1) * Math.min((patternDuration - t) * 2, 1);
                    left[i] = sample * env;
                    right[i] = sample * env;
                }
                break;

            case 'arp':
                const arpNotes = [0, 4, 7, 12, 7, 4]; // Up and down
                for (let step = 0; step < 16; step++) {
                    const stepStart = Math.floor(step * stepDuration * sampleRate);
                    const freq = baseFreq * Math.pow(2, arpNotes[step % arpNotes.length] / 12);

                    for (let i = 0; i < stepDuration * sampleRate * 0.8 && stepStart + i < bufferLength; i++) {
                        const t = i / sampleRate;
                        const env = Math.exp(-t * 10);
                        const sample = (Math.sin(2 * Math.PI * freq * t) +
                            Math.sin(4 * Math.PI * freq * t) * 0.3) * env * 0.3;
                        left[stepStart + i] += sample;
                        right[stepStart + i] += sample;
                    }
                }
                break;

            case 'lead':
                const leadNotes = [0, 0, 7, 5, 3, 0, -2, 0];
                for (let step = 0; step < 16; step += 2) {
                    const stepStart = Math.floor(step * stepDuration * sampleRate);
                    const freq = baseFreq * 2 * Math.pow(2, leadNotes[(step / 2) % leadNotes.length] / 12);

                    for (let i = 0; i < stepDuration * sampleRate * 1.5 && stepStart + i < bufferLength; i++) {
                        const t = i / sampleRate;
                        const env = Math.exp(-t * 4);
                        // Sawtooth-ish
                        const sample = ((t * freq % 1) * 2 - 1) * env * 0.25;
                        left[stepStart + i] += sample;
                        right[stepStart + i] += sample;
                    }
                }
                break;

            case 'chord':
                // Stabs
                const stabChord = [0, 4, 7, 11];
                for (const step of [0, 4, 8, 10, 12]) {
                    const stepStart = Math.floor(step * stepDuration * sampleRate);

                    for (let i = 0; i < stepDuration * sampleRate * 0.5 && stepStart + i < bufferLength; i++) {
                        const t = i / sampleRate;
                        let sample = 0;
                        for (const note of stabChord) {
                            const freq = baseFreq * Math.pow(2, note / 12);
                            sample += Math.sin(2 * Math.PI * freq * t);
                        }
                        const env = Math.exp(-t * 15);
                        left[stepStart + i] += sample * env * 0.15;
                        right[stepStart + i] += sample * env * 0.15;
                    }
                }
                break;
        }

        return { buffer, steps: null };
    }

    // Create FX pattern
    createFXPattern(type) {
        const sampleRate = this.audioContext.sampleRate;
        const patternDuration = (60 / this.bpm) * 4; // 1 bar
        const bufferLength = Math.floor(patternDuration * sampleRate);

        const buffer = this.audioContext.createBuffer(2, bufferLength, sampleRate);
        const left = buffer.getChannelData(0);
        const right = buffer.getChannelData(1);

        switch (type) {
            case 'riser':
                for (let i = 0; i < bufferLength; i++) {
                    const t = i / sampleRate;
                    const progress = i / bufferLength;
                    const freq = 200 + progress * 2000;
                    const env = progress * 0.5;
                    const noise = (Math.random() * 2 - 1) * progress * 0.3;
                    const sample = Math.sin(2 * Math.PI * freq * t) * env + noise;
                    left[i] = sample;
                    right[i] = sample;
                }
                break;

            case 'impact':
                for (let i = 0; i < bufferLength * 0.3; i++) {
                    const t = i / sampleRate;
                    const freq = 80 * Math.exp(-t * 5);
                    const env = Math.exp(-t * 3);
                    const noise = (Math.random() * 2 - 1) * Math.exp(-t * 10);
                    const sample = (Math.sin(2 * Math.PI * freq * t) * 0.8 + noise * 0.5) * env;
                    left[i] = sample;
                    right[i] = sample;
                }
                break;

            case 'sweep':
                for (let i = 0; i < bufferLength; i++) {
                    const t = i / sampleRate;
                    const progress = i / bufferLength;
                    const noise = Math.random() * 2 - 1;
                    // Simulated filter sweep on noise
                    const filtered = noise * (0.3 + progress * 0.7);
                    left[i] = filtered * 0.4;
                    right[i] = filtered * 0.4;
                }
                break;

            case 'noise':
                for (let i = 0; i < bufferLength; i++) {
                    const t = i / sampleRate;
                    const noise = Math.random() * 2 - 1;
                    const env = Math.sin(t * 4) * 0.5 + 0.5;
                    left[i] = noise * env * 0.2;
                    right[i] = noise * env * 0.2;
                }
                break;
        }

        return { buffer, steps: null };
    }

    // UI Rendering
    render(container) {
        this.container = container;
        container.innerHTML = '';
        container.className = 'clip-launcher';

        // Create header row (track names)
        const headerRow = document.createElement('div');
        headerRow.className = 'clip-header-row';

        // Scene label column
        const sceneLabel = document.createElement('div');
        sceneLabel.className = 'clip-scene-label';
        sceneLabel.textContent = 'SCENE';
        headerRow.appendChild(sceneLabel);

        // Track headers
        for (let t = 0; t < this.numTracks; t++) {
            const header = document.createElement('div');
            header.className = 'clip-track-header';
            header.style.borderColor = this.tracks[t].color;
            header.innerHTML = `
                <span class="track-name">${this.tracks[t].name}</span>
                <div class="track-controls">
                    <button class="track-mute ${this.tracks[t].muted ? 'active' : ''}" data-track="${t}">M</button>
                    <button class="track-solo ${this.tracks[t].solo ? 'active' : ''}" data-track="${t}">S</button>
                </div>
            `;
            headerRow.appendChild(header);

            // Bind mute/solo
            header.querySelector('.track-mute').addEventListener('click', () => this.toggleMute(t));
            header.querySelector('.track-solo').addEventListener('click', () => this.toggleSolo(t));
        }
        container.appendChild(headerRow);

        // Create clip grid
        for (let s = 0; s < this.numScenes; s++) {
            const row = document.createElement('div');
            row.className = 'clip-row';

            // Scene trigger button
            const sceneTrigger = document.createElement('div');
            sceneTrigger.className = 'clip-scene-trigger';
            sceneTrigger.innerHTML = `<span>▶</span><span>SC ${s + 1}</span>`;
            sceneTrigger.addEventListener('click', () => this.triggerScene(s));
            row.appendChild(sceneTrigger);

            // Clips for each track
            for (let t = 0; t < this.numTracks; t++) {
                const clip = document.createElement('div');
                clip.className = 'clip-cell';
                clip.dataset.track = t;
                clip.dataset.scene = s;
                clip.style.setProperty('--track-color', this.tracks[t].color);

                const clipData = this.clips[t][s];
                clip.innerHTML = `
                    <div class="clip-content">
                        <span class="clip-name">${clipData.name}</span>
                        <div class="clip-indicator"></div>
                    </div>
                `;

                clip.addEventListener('click', () => this.toggleClip(t, s));
                row.appendChild(clip);
            }

            container.appendChild(row);
        }

        // Transport controls
        const transport = document.createElement('div');
        transport.className = 'clip-transport';
        transport.innerHTML = `
            <button id="clip-play" class="transport-btn ${this.isPlaying ? 'active' : ''}">
                <span class="transport-icon">${this.isPlaying ? '⏹' : '▶'}</span>
                <span>${this.isPlaying ? 'STOP' : 'PLAY'}</span>
            </button>
            <div class="bpm-control">
                <label>BPM</label>
                <input type="number" id="clip-bpm" value="${this.bpm}" min="60" max="200">
            </div>
            <button id="clip-stop-all" class="transport-btn">
                <span class="transport-icon">⏹</span>
                <span>STOP ALL</span>
            </button>
        `;
        container.appendChild(transport);

        // Bind transport
        document.getElementById('clip-play').addEventListener('click', () => this.togglePlayback());
        document.getElementById('clip-bpm').addEventListener('change', (e) => {
            this.setBPM(parseInt(e.target.value));
        });
        document.getElementById('clip-stop-all').addEventListener('click', () => this.stopAllClips());
    }

    toggleClip(track, scene) {
        if (this.activeClips[track] === scene) {
            // Stop this clip
            this.stopClip(track);
        } else {
            // Queue or start this clip
            if (this.isPlaying) {
                this.queuedClips[track] = scene;
                this.updateClipUI();
            } else {
                this.startClip(track, scene);
            }
        }
    }

    startClip(track, scene) {
        // Stop any currently playing clip on this track first
        this.stopClip(track);

        this.activeClips[track] = scene;
        this.queuedClips[track] = -1;

        const clip = this.clips[track][scene];
        if (clip && clip.pattern && clip.pattern.buffer) {
            // Create source and play
            const source = this.audioContext.createBufferSource();
            source.buffer = clip.pattern.buffer;
            source.loop = true;
            source.connect(this.trackGains[track]);
            source.start();

            // Store source in separate array (not on clip object)
            this.activeSources[track] = source;
        } else if (clip && clip.buffer) {
            // For clips where buffer is directly on the clip
            const source = this.audioContext.createBufferSource();
            source.buffer = clip.buffer;
            source.loop = true;
            source.connect(this.trackGains[track]);
            source.start();

            this.activeSources[track] = source;
        }

        this.updateClipUI();
    }

    stopClip(track) {
        // Stop the active source for this track
        if (this.activeSources[track]) {
            try {
                this.activeSources[track].stop();
            } catch (e) {
                // Source may have already stopped
            }
            this.activeSources[track] = null;
        }
        this.activeClips[track] = -1;
        this.queuedClips[track] = -1;
        this.updateClipUI();
    }

    triggerScene(scene) {
        for (let t = 0; t < this.numTracks; t++) {
            if (this.isPlaying) {
                this.queuedClips[t] = scene;
            } else {
                this.stopClip(t);
                this.startClip(t, scene);
            }
        }
        this.updateClipUI();
    }

    stopAllClips() {
        for (let t = 0; t < this.numTracks; t++) {
            this.stopClip(t);
        }
    }

    toggleMute(track) {
        this.tracks[track].muted = !this.tracks[track].muted;
        this.trackGains[track].gain.value = this.tracks[track].muted ? 0 : 1;
        this.updateClipUI();
    }

    toggleSolo(track) {
        this.tracks[track].solo = !this.tracks[track].solo;

        // Check if any track is soloed
        const anySolo = this.tracks.some(t => t.solo);

        for (let t = 0; t < this.numTracks; t++) {
            if (anySolo) {
                this.trackGains[t].gain.value = this.tracks[t].solo ? 1 : 0;
            } else {
                this.trackGains[t].gain.value = this.tracks[t].muted ? 0 : 1;
            }
        }

        this.updateClipUI();
    }

    togglePlayback() {
        if (this.isPlaying) {
            this.stop();
        } else {
            this.start();
        }
    }

    start() {
        this.isPlaying = true;
        this.currentBeat = 0;

        // Start scheduler
        const stepDuration = (60 / this.bpm) / 4 * 1000; // 16th note in ms

        this.schedulerInterval = setInterval(() => {
            this.tick();
        }, stepDuration);

        this.updateClipUI();
        this.updateTransportUI();
    }

    stop() {
        this.isPlaying = false;

        if (this.schedulerInterval) {
            clearInterval(this.schedulerInterval);
            this.schedulerInterval = null;
        }

        this.updateTransportUI();
    }

    tick() {
        this.currentBeat = (this.currentBeat + 1) % this.patternLength;

        // On bar start, process queued clips
        if (this.currentBeat === 0) {
            for (let t = 0; t < this.numTracks; t++) {
                if (this.queuedClips[t] >= 0) {
                    this.stopClip(t);
                    this.startClip(t, this.queuedClips[t]);
                }
            }
        }

        // Visual beat callback
        if (this.onBeatCallback) {
            this.onBeatCallback(this.currentBeat);
        }

        this.updateBeatIndicator();
    }

    updateBeatIndicator() {
        // Pulse active clips on beats
        if (this.currentBeat % 4 === 0) {
            const activeCells = this.container?.querySelectorAll('.clip-cell.playing');
            activeCells?.forEach(cell => {
                cell.classList.add('beat-pulse');
                setTimeout(() => cell.classList.remove('beat-pulse'), 100);
            });
        }
    }

    updateClipUI() {
        if (!this.container) return;

        const cells = this.container.querySelectorAll('.clip-cell');
        cells.forEach(cell => {
            const track = parseInt(cell.dataset.track);
            const scene = parseInt(cell.dataset.scene);

            cell.classList.remove('playing', 'queued', 'muted');

            if (this.activeClips[track] === scene) {
                cell.classList.add('playing');
            }
            if (this.queuedClips[track] === scene) {
                cell.classList.add('queued');
            }
            if (this.tracks[track].muted) {
                cell.classList.add('muted');
            }
        });

        // Update mute/solo buttons
        const muteButtons = this.container.querySelectorAll('.track-mute');
        const soloButtons = this.container.querySelectorAll('.track-solo');

        muteButtons.forEach((btn, i) => {
            btn.classList.toggle('active', this.tracks[i].muted);
        });
        soloButtons.forEach((btn, i) => {
            btn.classList.toggle('active', this.tracks[i].solo);
        });
    }

    updateTransportUI() {
        const playBtn = document.getElementById('clip-play');
        if (playBtn) {
            playBtn.classList.toggle('active', this.isPlaying);
            playBtn.innerHTML = `
                <span class="transport-icon">${this.isPlaying ? '⏹' : '▶'}</span>
                <span>${this.isPlaying ? 'STOP' : 'PLAY'}</span>
            `;
        }
    }

    setBPM(bpm) {
        this.bpm = Math.max(60, Math.min(200, bpm));

        // Restart scheduler if playing
        if (this.isPlaying) {
            this.stop();
            this.start();
        }

        // Regenerate clips with new tempo
        this.generateClips();
    }

    setVolume(volume) {
        if (this.masterGain) {
            this.masterGain.gain.value = volume;
        }
    }

    getOutputNode() {
        return this.masterGain;
    }
}

export default ClipLauncher;
