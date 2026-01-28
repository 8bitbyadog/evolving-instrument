// Keyboard Controller - Maps computer keyboard to musical functions
class KeyboardController {
    constructor(audioEngine, musicTheory, arpeggiator, beatEngine) {
        this.audioEngine = audioEngine;
        this.musicTheory = musicTheory;
        this.arpeggiator = arpeggiator;
        this.beatEngine = beatEngine;

        // State
        this.playMode = 'polyphonic';
        this.activeKeys = new Set();
        this.keyToNote = new Map();
        this.isShiftDown = false;
        this.isOptDown = false;

        // Keys
        this.whiteKeys = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"];
        this.blackKeys = ['w', 'e', 't', 'y', 'u', 'o', 'p'];
        this.octaveDownKey = 'z';
        this.octaveUpKey = 'x';

        this.setupKeyMapping();
        this.bindEvents();
    }

    setupKeyMapping() {
        // Map white keys to scale degrees (starting at middle C)
        this.whiteKeys.forEach((key, index) => {
            const degree = index + 1;
            this.keyToNote.set(key, { type: 'white', degree });
        });

        // Map black keys to chromatic notes between white keys
        // W E (gap) Y U I (gap) P
        const blackKeyDegrees = [
            { degree: 1, offset: 1 },  // W = C# (between C and D)
            { degree: 2, offset: 1 },  // E = D# (between D and E)
            { degree: 4, offset: 1 },  // Y = F# (between F and G)
            { degree: 5, offset: 1 },  // U = G# (between G and A)
            { degree: 6, offset: 1 },  // I = A# (between A and B)
            { degree: 8, offset: 1 }   // P = C# next octave
        ];

        this.blackKeys.forEach((key, index) => {
            if (index < blackKeyDegrees.length) {
                this.keyToNote.set(key, {
                    type: 'black',
                    degree: blackKeyDegrees[index].degree,
                    offset: blackKeyDegrees[index].offset
                });
            }
        });
    }

    bindEvents() {
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
    }

    handleKeyDown(e) {
        // Track modifiers
        if (e.key === 'Shift') {
            this.isShiftDown = true;
            this.updateModifierUI();
            return;
        }
        if (e.key === 'Alt') {
            this.isOptDown = true;
            this.updateModifierUI();
            return;
        }

        const key = e.key.toLowerCase();
        if (this.activeKeys.has(key)) return;
        this.activeKeys.add(key);

        // Standard controls (without modifiers)
        if (!this.isShiftDown && !this.isCmdDown) {
            if (key === this.octaveDownKey) {
                this.musicTheory.setOctave(this.musicTheory.currentOctave - 1);
                this.updateUI();
                return;
            }
            if (key === this.octaveUpKey) {
                this.musicTheory.setOctave(this.musicTheory.currentOctave + 1);
                this.updateUI();
                return;
            }
        }

        // Action routing based on modifiers
        if (this.isShiftDown && this.isOptDown) {
            // Punch-in FX triggers
            this.handleFXTrigger(key);
        } else if (this.isShiftDown) {
            // Arpeggiator note selection
            this.handleArpSelection(key);
        } else {
            // Standard piano playing
            if (this.keyToNote.has(key)) {
                this.playKey(key);
                this.highlightKey(key, true);
            }
        }
    }

    handleKeyUp(e) {
        if (e.key === 'Shift') {
            this.isShiftDown = false;
            this.updateModifierUI();
            return;
        }
        if (e.key === 'Alt') {
            this.isOptDown = false;
            this.updateModifierUI();
            return;
        }

        const key = e.key.toLowerCase();
        this.activeKeys.delete(key);

        // Stop piano keys
        if (this.keyToNote.has(key)) {
            this.stopKey(key);
            this.highlightKey(key, false);
        }

        // Stop punch-in FX if active
        if (this.isOptDown && this.isShiftDown) {
            this.stopFXTrigger(key);
        }
    }

    handleArpSelection(key) {
        if (!this.keyToNote.has(key)) return;
        const midiNote = this.getMidiNote(key);
        this.arpeggiator.toggleNote(midiNote);
        this.highlightKey(key, this.arpeggiator.currentNotes.includes(midiNote));
    }

    handleFXTrigger(key) {
        // Map keys to specific XY FX pad behaviors
        // For now, let's just trigger a stutter burst
        if (window.app && window.app.fxPad) {
            const fxMap = {
                'a': 'stutter',
                's': 'filter',
                'd': 'gate',
                'f': 'bitcrush',
                'g': 'tapeStop'
            };
            const fx = fxMap[key];
            if (fx) {
                window.app.fxPad.setEffect(fx);
                window.app.fxPad.activateEffect();
            }
        }
    }

    stopFXTrigger(key) {
        if (window.app && window.app.fxPad) {
            window.app.fxPad.deactivateEffect();
        }
    }

    updateModifierUI() {
        const shiftBtn = document.getElementById('shift-indicator');
        const optBtn = document.getElementById('opt-indicator');
        if (shiftBtn) shiftBtn.classList.toggle('active', this.isShiftDown);
        if (optBtn) optBtn.classList.toggle('active', this.isOptDown);
    }

    getMidiNote(key) {
        const noteInfo = this.keyToNote.get(key);
        if (!noteInfo) return 60;
        return noteInfo.type === 'white'
            ? this.musicTheory.getScaleNote(noteInfo.degree)
            : this.musicTheory.getScaleNote(noteInfo.degree) + noteInfo.offset;
    }

    playKey(key) {
        const noteInfo = this.keyToNote.get(key);
        if (!noteInfo) return;

        let midiNote;

        if (noteInfo.type === 'white') {
            midiNote = this.musicTheory.getScaleNote(noteInfo.degree);
        } else {
            // Black key - get white key note and add offset
            midiNote = this.musicTheory.getScaleNote(noteInfo.degree) + noteInfo.offset;
        }

        switch (this.playMode) {
            case 'monophonic':
                this.audioEngine.stopAllNotes();
                this.audioEngine.playNote(midiNote);
                break;

            case 'polyphonic':
                this.audioEngine.playNote(midiNote);
                break;

            case 'chord':
                this.audioEngine.stopAllNotes();
                const chord = this.musicTheory.buildChord(noteInfo.degree);
                chord.forEach(note => this.audioEngine.playNote(note));
                break;
        }
    }

    stopKey(key) {
        const noteInfo = this.keyToNote.get(key);
        if (!noteInfo) return;

        let midiNote;

        if (noteInfo.type === 'white') {
            midiNote = this.musicTheory.getScaleNote(noteInfo.degree);
        } else {
            midiNote = this.musicTheory.getScaleNote(noteInfo.degree) + noteInfo.offset;
        }

        if (this.playMode === 'chord') {
            const chord = this.musicTheory.buildChord(noteInfo.degree);
            chord.forEach(note => this.audioEngine.stopNote(note));
        } else {
            this.audioEngine.stopNote(midiNote);
        }
    }

    setPlayMode(mode) {
        this.playMode = mode;
        this.audioEngine.stopAllNotes();
        this.updateUI();
    }

    highlightKey(key, active) {
        const keyElement = document.querySelector(`[data-key="${key}"]`);
        if (keyElement) {
            if (active) {
                keyElement.classList.add('active');
            } else {
                keyElement.classList.remove('active');
            }
        }
    }

    updateBeatUI(beatIndex) {
        const beatElement = document.querySelector(`[data-beat="${beatIndex}"]`);
        if (beatElement) {
            const section = this.beatEngine.sections.get(beatIndex);
            if (section && section.isPlaying) {
                beatElement.classList.add('active');
            } else {
                beatElement.classList.remove('active');
            }
        }
    }

    updateUI() {
        // Update octave display
        const octaveNum = document.getElementById('octave-num');
        if (octaveNum) {
            octaveNum.textContent = this.musicTheory.currentOctave;
        }

        // Update mode display
        const modeText = document.getElementById('current-mode-text');
        if (modeText) {
            modeText.textContent = this.playMode.toUpperCase();
        }
    }
}

export default KeyboardController;
