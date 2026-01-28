// Main Application Controller
import AudioEngine from './audio-engine.js';
import MusicTheory from './music-theory.js';
import Arpeggiator from './arpeggiator.js';
import BeatEngine from './beat-engine.js';
import KeyboardController from './keyboard-controller.js';
import ClipLauncher from './clip-launcher.js';
import FXPad from './fx-pad.js';
import Visualizer from './visualizer.js';
import AutomationRecorder from './automation-recorder.js';

class MusicGadgetApp {
    constructor() {
        this.audioEngine = null;
        this.musicTheory = null;
        this.arpeggiator = null;
        this.beatEngine = null;
        this.keyboardController = null;
        this.clipLauncher = null;
        this.fxPad = null;
        this.visualizer = null;
        this.automationRecorder = null;
        this.isInitialized = false;
        this.startTime = 0;
        this.currentProgression = null;
        this.progressionIndex = 0;
        this.progressionInterval = null;
    }

    async init() {
        if (this.isInitialized) return;

        // Initialize audio engine
        this.audioEngine = new AudioEngine();
        await this.audioEngine.init();

        // Initialize music theory
        this.musicTheory = new MusicTheory();

        // Initialize arpeggiator
        this.arpeggiator = new Arpeggiator(this.audioEngine);

        // Initialize beat engine (legacy, for backwards compatibility)
        this.beatEngine = new BeatEngine(this.audioEngine.audioContext);
        await this.beatEngine.init();

        // Initialize keyboard controller
        this.keyboardController = new KeyboardController(
            this.audioEngine,
            this.musicTheory,
            this.arpeggiator,
            this.beatEngine
        );

        // Initialize clip launcher
        this.clipLauncher = new ClipLauncher(this.audioEngine.audioContext, 120);
        await this.clipLauncher.init();

        // Render clip launcher
        const clipContainer = document.getElementById('clip-launcher-container');
        if (clipContainer) {
            this.clipLauncher.render(clipContainer);
        }

        // Initialize Automation Recorder
        this.automationRecorder = new AutomationRecorder(120);
        this.startTime = performance.now();

        // Initialize FX Pad
        this.fxPad = new FXPad(this.audioEngine.audioContext);
        const fxCanvas = document.getElementById('fx-pad-canvas');
        if (fxCanvas) {
            // New Routing: Synth + ClipLauncher -> FX Pad -> Mastering -> Destination
            const synthOutput = this.audioEngine.getPreMasterNode();
            const clipOutput = this.clipLauncher.getOutputNode();

            // Disconnect sync from mastering so we can insert FX pad
            this.audioEngine.disconnectPreMaster();

            // Connect synth and clips to FX pad input
            // We use a gain node as a mixer if needed, but for now we skip that and connect both to FX pad
            this.fxPad.init(fxCanvas, synthOutput, this.audioEngine.getMasteringInput());
            clipOutput.connect(this.fxPad.getInputNode());
        }

        // Initialize Visualizer
        this.visualizer = new Visualizer(this.audioEngine.audioContext);
        const vizCanvas = document.getElementById('visualizer-canvas');
        if (vizCanvas) {
            // Visualize from the master analyser (post-mastering)
            this.visualizer.init(vizCanvas, this.audioEngine.getMasteringAnalyser());
        }

        // Global animation loop for automation and UI updates
        this.startGlobalLoop();

        this.isInitialized = true;
        this.setupUIControls();
        this.keyboardController.updateUI();

        console.log('Music Gadget initialized with all components!');
    }

    setupUIControls() {
        // Play mode buttons
        document.querySelectorAll('[data-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const mode = btn.dataset.mode;
                this.keyboardController.setPlayMode(mode);
                this.updateModeButtons(mode);
            });
        });

        // Scale selector
        const scaleSelect = document.getElementById('scale-select');
        if (scaleSelect) {
            scaleSelect.addEventListener('change', (e) => {
                this.musicTheory.setScale(e.target.value);
                this.keyboardController.updateUI();
            });
        }

        // Key selector
        const keySelect = document.getElementById('key-select');
        if (keySelect) {
            keySelect.addEventListener('change', (e) => {
                this.musicTheory.setKey(e.target.value);
                this.keyboardController.updateUI();
            });
        }

        // Waveform selector
        const waveformSelect = document.getElementById('waveform-select');
        if (waveformSelect) {
            waveformSelect.addEventListener('change', (e) => {
                this.audioEngine.setWaveform(e.target.value);
            });
        }

        // Arpeggiator controls
        const arpToggle = document.getElementById('arp-toggle');
        if (arpToggle) {
            arpToggle.addEventListener('click', () => {
                this.toggleArpeggiator();
            });
        }

        // Arp static note buttons
        document.querySelectorAll('.arp-note-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const note = parseInt(btn.dataset.note);
                this.arpeggiator.toggleNote(note);
                btn.classList.toggle('active', this.arpeggiator.currentNotes.includes(note));
            });
        });

        const arpBPM = document.getElementById('arp-bpm');
        if (arpBPM) {
            arpBPM.addEventListener('input', (e) => {
                const bpm = parseInt(e.target.value);
                this.arpeggiator.setBPM(bpm);
                // Sync BPM across components
                if (this.clipLauncher) {
                    this.clipLauncher.setBPM(bpm);
                }
                const bpmDisplay = document.getElementById('bpm-display');
                if (bpmDisplay) bpmDisplay.textContent = bpm;
                const bpmStatus = document.getElementById('bpm-status');
                if (bpmStatus) bpmStatus.textContent = bpm;
            });
        }

        // Chord progression selector
        const progressionSelect = document.getElementById('progression-select');
        if (progressionSelect) {
            progressionSelect.addEventListener('change', (e) => {
                this.setProgression(e.target.value);
            });
        }

        // Filter cutoff
        const filterCutoff = document.getElementById('filter-cutoff');
        if (filterCutoff) {
            filterCutoff.addEventListener('input', (e) => {
                this.audioEngine.setFilterCutoff(parseInt(e.target.value));
            });
        }

        // Master volume
        const masterVolume = document.getElementById('master-volume');
        if (masterVolume) {
            masterVolume.addEventListener('input', (e) => {
                this.audioEngine.setMasterVolume(parseFloat(e.target.value));
            });
        }

        // FX Pad effect selector
        document.querySelectorAll('.fx-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const fx = btn.dataset.fx;
                if (this.fxPad) {
                    this.fxPad.setEffect(fx);
                }
                // Update active state
                document.querySelectorAll('.fx-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Update octave display
        const octaveNum = document.getElementById('octave-num');
        if (octaveNum) {
            octaveNum.textContent = this.musicTheory.currentOctave;
        }

        // Automation Controls
        const recBtn = document.getElementById('rec-btn');
        if (recBtn) {
            recBtn.addEventListener('click', () => {
                if (this.automationRecorder.isRecording) {
                    this.automationRecorder.stopRecording();
                    recBtn.classList.remove('active');
                } else {
                    this.automationRecorder.startRecording();
                    recBtn.classList.add('active');
                }
            });
        }

        const clearAuto = document.getElementById('clear-automation');
        if (clearAuto) {
            clearAuto.addEventListener('click', () => {
                this.automationRecorder.clear();
            });
        }

        // Setup UI Pulse from AudioEngine
        const pulseOverlay = document.getElementById('ui-pulse-overlay');
        if (pulseOverlay) {
            this.audioEngine.setNoteCallback((note, type) => {
                if (type === 'on') {
                    pulseOverlay.classList.remove('active');
                    void pulseOverlay.offsetWidth; // Trigger reflow
                    pulseOverlay.classList.add('active');

                    // Remove active class after animation
                    setTimeout(() => {
                        pulseOverlay.classList.remove('active');
                    }, 100);
                }
            });
        }
    }

    toggleArpeggiator() {
        const arpToggle = document.getElementById('arp-toggle');

        if (this.arpeggiator.isActive) {
            this.arpeggiator.stop();
            if (arpToggle) {
                arpToggle.classList.remove('active');
                arpToggle.innerHTML = '<span class="toggle-icon">▶</span><span class="toggle-text">START</span>';
            }
        } else {
            // Set notes from current scale
            const scaleNotes = this.musicTheory.getScaleNotes();
            this.arpeggiator.setNotes(scaleNotes);
            this.arpeggiator.start();
            if (arpToggle) {
                arpToggle.classList.add('active');
                arpToggle.innerHTML = '<span class="toggle-icon">⏹</span><span class="toggle-text">STOP</span>';
            }
        }
    }

    setProgression(progressionName) {
        this.currentProgression = progressionName;

        if (this.progressionInterval) {
            clearInterval(this.progressionInterval);
            this.progressionInterval = null;
        }

        if (progressionName && progressionName !== 'none') {
            this.progressionIndex = 0;
            this.playProgressionChord();

            // Auto-advance progression
            const beatsPerChord = 4;
            const bpm = this.arpeggiator.bpm;
            const interval = (60 / bpm) * beatsPerChord * 1000;

            this.progressionInterval = setInterval(() => {
                this.playProgressionChord();
            }, interval);
        } else {
            // Reset display
            const progressionDisplay = document.getElementById('progression-display');
            if (progressionDisplay) {
                progressionDisplay.textContent = '—';
            }
        }
    }

    playProgressionChord() {
        if (!this.currentProgression) return;

        const progression = this.musicTheory.getProgression(this.currentProgression);
        if (!progression || progression.length === 0) return;

        const chord = progression[this.progressionIndex];

        // Stop previous notes
        this.audioEngine.stopAllNotes();

        // Play chord
        chord.forEach(note => this.audioEngine.playNote(note));

        // Update arpeggiator notes if active
        if (this.arpeggiator.isActive) {
            this.arpeggiator.setNotes(chord);
        }

        // Update UI before advancing
        this.updateProgressionUI();

        // Advance to next chord
        this.progressionIndex = (this.progressionIndex + 1) % progression.length;
    }

    updateProgressionUI() {
        const progressionDisplay = document.getElementById('progression-display');
        if (progressionDisplay && this.currentProgression) {
            const progression = this.musicTheory.progressions[this.currentProgression];
            if (progression) {
                const currentDegree = progression[this.progressionIndex];
                progressionDisplay.textContent = this.romanNumeral(currentDegree);
            }
        }
    }

    romanNumeral(num) {
        const numerals = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
        return numerals[num - 1] || num.toString();
    }

    updateModeButtons(activeMode) {
        document.querySelectorAll('[data-mode]').forEach(btn => {
            if (btn.dataset.mode === activeMode) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        // Update mode display
        const modeText = document.getElementById('current-mode-text');
        if (modeText) {
            modeText.textContent = activeMode.toUpperCase();
        }
    }

    startGlobalLoop() {
        const tick = () => {
            const now = performance.now();
            const elapsed = now - this.startTime;

            // Playback automation
            if (this.automationRecorder && !this.automationRecorder.isRecording) {
                const autoParams = this.automationRecorder.update(elapsed);
                this.applyAutomation(autoParams);
            }

            // Record automation (if recording)
            if (this.automationRecorder && this.automationRecorder.isRecording) {
                this.captureCurrentParameters();
            }

            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    captureCurrentParameters() {
        // Record Filter Cutoff
        const filterVal = document.getElementById('filter-cutoff')?.value;
        if (filterVal) this.automationRecorder.record('filter-cutoff', parseFloat(filterVal));

        // Record FX Pad position if active
        if (this.fxPad && this.fxPad.isActive) {
            this.automationRecorder.record('fx-x', this.fxPad.mouseX);
            this.automationRecorder.record('fx-y', this.fxPad.mouseY);
        }
    }

    applyAutomation(params) {
        if (params['filter-cutoff'] !== undefined) {
            const val = params['filter-cutoff'];
            this.audioEngine.setFilterCutoff(val);
            // Update UI
            const el = document.getElementById('filter-cutoff');
            if (el) el.value = val;
        }

        if (params['fx-x'] !== undefined && params['fx-y'] !== undefined) {
            if (this.fxPad && !this.fxPad.isMouseDown) {
                this.fxPad.mouseX = params['fx-x'];
                this.fxPad.mouseY = params['fx-y'];
                this.fxPad.updateEffectParams();
            }
        }
    }
}

// Initialize app on user interaction
let app = null;

document.addEventListener('DOMContentLoaded', () => {
    const startButton = document.getElementById('start-button');
    const startScreen = document.getElementById('start-screen');
    const mainInterface = document.getElementById('main-interface');

    if (startButton) {
        startButton.addEventListener('click', async () => {
            if (!app) {
                // Show loading state
                startButton.textContent = 'LOADING...';
                startButton.disabled = true;

                try {
                    app = new MusicGadgetApp();
                    await app.init();

                    // Fade out start screen
                    startScreen.style.transition = 'opacity 0.5s ease';
                    startScreen.style.opacity = '0';

                    setTimeout(() => {
                        startScreen.style.display = 'none';
                        mainInterface.style.display = 'block';
                        mainInterface.style.opacity = '0';
                        mainInterface.style.transition = 'opacity 0.5s ease';

                        requestAnimationFrame(() => {
                            mainInterface.style.opacity = '1';
                        });
                    }, 500);
                } catch (error) {
                    console.error('Failed to initialize app:', error);
                    startButton.textContent = 'ERROR - RETRY';
                    startButton.disabled = false;
                }
            }
        });
    }
});

export default MusicGadgetApp;
