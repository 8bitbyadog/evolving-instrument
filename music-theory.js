// Music Theory Engine - Scales, Chords, and Progressions
class MusicTheory {
    constructor() {
        // Scale intervals (in semitones from root)
        this.scales = {
            'major': [0, 2, 4, 5, 7, 9, 11],
            'minor': [0, 2, 3, 5, 7, 8, 10],
            'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
            'melodic-minor': [0, 2, 3, 5, 7, 9, 11],
            'pentatonic-major': [0, 2, 4, 7, 9],
            'pentatonic-minor': [0, 3, 5, 7, 10],
            'blues': [0, 3, 5, 6, 7, 10],
            'dorian': [0, 2, 3, 5, 7, 9, 10],
            'phrygian': [0, 1, 3, 5, 7, 8, 10],
            'lydian': [0, 2, 4, 6, 7, 9, 11],
            'mixolydian': [0, 2, 4, 5, 7, 9, 10],
            'locrian': [0, 1, 3, 5, 6, 8, 10],
            'whole-tone': [0, 2, 4, 6, 8, 10],
            'chromatic': [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
        };

        // Note names to MIDI note numbers (C4 = middle C = 60)
        this.noteNames = {
            'C': 0, 'C#': 1, 'Db': 1,
            'D': 2, 'D#': 3, 'Eb': 3,
            'E': 4,
            'F': 5, 'F#': 6, 'Gb': 6,
            'G': 7, 'G#': 8, 'Ab': 8,
            'A': 9, 'A#': 10, 'Bb': 10,
            'B': 11
        };

        // Chord progressions (scale degrees, 1-indexed)
        this.progressions = {
            'I-IV-V': [1, 4, 5],
            'I-V-vi-IV': [1, 5, 6, 4],
            'I-vi-IV-V': [1, 6, 4, 5],
            'ii-V-I': [2, 5, 1],
            'I-IV-I-V': [1, 4, 1, 5],
            'vi-IV-I-V': [6, 4, 1, 5],
            'I-vi-ii-V': [1, 6, 2, 5],
            'I-III-IV-iv': [1, 3, 4, 4],
            'I-V-vi-iii-IV-I-IV-V': [1, 5, 6, 3, 4, 1, 4, 5]
        };

        this.currentKey = 'C';
        this.currentScale = 'major';
        this.currentOctave = 4; // Middle octave
    }

    // Get MIDI note number for a scale degree in current key/scale
    getScaleNote(degree, octave = this.currentOctave) {
        const rootNote = this.noteNames[this.currentKey];
        const scaleIntervals = this.scales[this.currentScale];
        const scaleIndex = (degree - 1) % scaleIntervals.length;
        const octaveOffset = Math.floor((degree - 1) / scaleIntervals.length);

        return (octave + octaveOffset) * 12 + rootNote + scaleIntervals[scaleIndex];
    }

    // Get all notes in current scale for an octave
    getScaleNotes(octave = this.currentOctave) {
        const rootNote = this.noteNames[this.currentKey];
        const scaleIntervals = this.scales[this.currentScale];

        return scaleIntervals.map(interval =>
            octave * 12 + rootNote + interval
        );
    }

    // Build a chord from a scale degree (triad by default)
    buildChord(degree, octave = this.currentOctave, type = 'triad') {
        const chord = [];

        if (type === 'triad') {
            // Root, 3rd, 5th
            chord.push(this.getScaleNote(degree, octave));
            chord.push(this.getScaleNote(degree + 2, octave));
            chord.push(this.getScaleNote(degree + 4, octave));
        } else if (type === 'seventh') {
            // Root, 3rd, 5th, 7th
            chord.push(this.getScaleNote(degree, octave));
            chord.push(this.getScaleNote(degree + 2, octave));
            chord.push(this.getScaleNote(degree + 4, octave));
            chord.push(this.getScaleNote(degree + 6, octave));
        } else if (type === 'power') {
            // Root, 5th
            chord.push(this.getScaleNote(degree, octave));
            chord.push(this.getScaleNote(degree + 4, octave));
        }

        return chord;
    }

    // Get chord progression as array of chord arrays
    getProgression(progressionName, octave = this.currentOctave) {
        const degrees = this.progressions[progressionName];
        if (!degrees) return [];

        return degrees.map(degree => this.buildChord(degree, octave));
    }

    // Set current key
    setKey(key) {
        if (this.noteNames.hasOwnProperty(key)) {
            this.currentKey = key;
        }
    }

    // Set current scale
    setScale(scale) {
        if (this.scales.hasOwnProperty(scale)) {
            this.currentScale = scale;
        }
    }

    // Set current octave
    setOctave(octave) {
        this.currentOctave = Math.max(0, Math.min(8, octave));
    }

    // Get note name from MIDI number
    getNoteName(midiNote) {
        const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(midiNote / 12) - 1;
        const noteName = noteNames[midiNote % 12];
        return `${noteName}${octave}`;
    }
}

export default MusicTheory;
