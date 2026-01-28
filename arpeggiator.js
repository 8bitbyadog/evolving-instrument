// Arpeggiator Engine
class Arpeggiator {
    constructor(audioEngine) {
        this.audioEngine = audioEngine;
        this.isActive = false;
        this.currentNotes = [];
        this.pattern = 'up'; // up, down, up-down, random, chord
        this.bpm = 120;
        this.noteIndex = 0;
        this.intervalId = null;
        this.noteDuration = 0.8; // Percentage of beat duration
        this.currentPlayingNote = null;
    }

    // Set notes to arpeggiate
    setNotes(notes) {
        this.currentNotes = [...notes];
        this.noteIndex = 0;
    }

    // Toggle a note in the sequence
    toggleNote(note) {
        const index = this.currentNotes.indexOf(note);
        if (index === -1) {
            this.currentNotes.push(note);
            this.currentNotes.sort((a, b) => a - b);
        } else {
            this.currentNotes.splice(index, 1);
        }

        // If arpeggiator is running and we just cleared all notes, stop it
        if (this.currentNotes.length === 0 && this.isActive) {
            this.stop();
        } else if (this.currentNotes.length > 0 && !this.isActive) {
            // Optional: Auto-start when a note is added?
        }
    }

    // Clear all notes
    clearNotes() {
        this.currentNotes = [];
        if (this.isActive) this.stop();
    }

    // Start arpeggiator
    start() {
        if (this.isActive || this.currentNotes.length === 0) return;

        this.isActive = true;
        this.noteIndex = 0;

        const beatDuration = (60 / this.bpm) * 1000; // ms per beat

        this.intervalId = setInterval(() => {
            this.playNextNote();
        }, beatDuration);

        // Play first note immediately
        this.playNextNote();
    }

    // Stop arpeggiator
    stop() {
        this.isActive = false;

        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        if (this.currentPlayingNote !== null) {
            this.audioEngine.stopNote(this.currentPlayingNote);
            this.currentPlayingNote = null;
        }
    }

    // Play next note in pattern
    playNextNote() {
        if (this.currentNotes.length === 0) return;

        // Stop previous note
        if (this.currentPlayingNote !== null) {
            this.audioEngine.stopNote(this.currentPlayingNote);
        }

        let noteToPlay;

        switch (this.pattern) {
            case 'up':
                noteToPlay = this.currentNotes[this.noteIndex];
                this.noteIndex = (this.noteIndex + 1) % this.currentNotes.length;
                break;

            case 'down':
                noteToPlay = this.currentNotes[this.currentNotes.length - 1 - this.noteIndex];
                this.noteIndex = (this.noteIndex + 1) % this.currentNotes.length;
                break;

            case 'up-down':
                const upDownPattern = [...this.currentNotes, ...this.currentNotes.slice(1, -1).reverse()];
                noteToPlay = upDownPattern[this.noteIndex];
                this.noteIndex = (this.noteIndex + 1) % upDownPattern.length;
                break;

            case 'random':
                noteToPlay = this.currentNotes[Math.floor(Math.random() * this.currentNotes.length)];
                break;

            case 'chord':
                // Play all notes simultaneously
                this.currentNotes.forEach(note => this.audioEngine.playNote(note));
                setTimeout(() => {
                    this.currentNotes.forEach(note => this.audioEngine.stopNote(note));
                }, (60 / this.bpm) * 1000 * this.noteDuration);
                return;
        }

        // Play the note
        this.audioEngine.playNote(noteToPlay);
        this.currentPlayingNote = noteToPlay;

        // Schedule note stop
        const beatDuration = (60 / this.bpm) * 1000;
        setTimeout(() => {
            if (this.currentPlayingNote === noteToPlay) {
                this.audioEngine.stopNote(noteToPlay);
                this.currentPlayingNote = null;
            }
        }, beatDuration * this.noteDuration);
    }

    // Set pattern
    setPattern(pattern) {
        this.pattern = pattern;
        this.noteIndex = 0;
    }

    // Set BPM
    setBPM(bpm) {
        this.bpm = Math.max(30, Math.min(300, bpm));

        // Restart if active to apply new tempo
        if (this.isActive) {
            this.stop();
            this.start();
        }
    }

    // Set note duration (0-1)
    setNoteDuration(duration) {
        this.noteDuration = Math.max(0.1, Math.min(1, duration));
    }

    // Toggle on/off
    toggle() {
        if (this.isActive) {
            this.stop();
        } else {
            this.start();
        }
    }
}

export default Arpeggiator;
