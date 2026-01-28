// Automation Recorder - Captures and playback of parameter changes
class AutomationRecorder {
    constructor(bpm = 120) {
        this.bpm = bpm;
        this.isRecording = false;
        this.isPlaying = false;
        this.startTime = 0;
        this.loopLength = 4; // Loops in bars

        // Storage for multiple tracks of automation
        // Map of paramName -> Array of {time, value}
        this.tracks = new Map();

        // Active playback indices for each track
        this.playbackIndices = new Map();
    }

    setBPM(bpm) {
        this.bpm = bpm;
    }

    setLoopLength(bars) {
        this.loopLength = bars;
    }

    startRecording() {
        this.isRecording = true;
        this.startTime = performance.now();
        console.log('Automation recording started');
    }

    stopRecording() {
        this.isRecording = false;
        console.log('Automation recording stopped');
    }

    clear() {
        this.tracks.clear();
        this.playbackIndices.clear();
    }

    // Record a single frame of data
    record(paramId, value) {
        if (!this.isRecording) return;

        const now = performance.now();
        const barDuration = (60 / this.bpm) * 4 * 1000;
        const totalDuration = barDuration * this.loopLength;
        const elapsed = (now - this.startTime) % totalDuration;

        if (!this.tracks.has(paramId)) {
            this.tracks.set(paramId, []);
        }

        const track = this.tracks.get(paramId);
        track.push({ time: elapsed, value });

        // Sort by time to ensure playback works
        track.sort((a, b) => a.time - b.time);
    }

    // Update/Playback loop - returns values for active parameters
    update(elapsedSessionTime) {
        if (this.tracks.size === 0) return {};

        const barDuration = (60 / this.bpm) * 4 * 1000;
        const totalDuration = barDuration * this.loopLength;
        const loopTime = elapsedSessionTime % totalDuration;

        const results = {};

        for (const [paramId, events] of this.tracks.entries()) {
            if (events.length < 2) continue;

            // Find the current event based on loopTime
            // This is a simple linear search for now, could be optimized with binary search
            let nextIndex = events.findIndex(e => e.time > loopTime);

            if (nextIndex === -1) {
                // We're at the end of the loop, wrap to last event or first
                results[paramId] = events[events.length - 1].value;
            } else if (nextIndex === 0) {
                // We're before the first event, wrap to first
                results[paramId] = events[0].value;
            } else {
                // Interpolate between prev and next event
                const prev = events[nextIndex - 1];
                const next = events[nextIndex];
                const range = next.time - prev.time;
                const progress = (loopTime - prev.time) / range;

                results[paramId] = prev.value + (next.value - prev.value) * progress;
            }
        }

        return results;
    }
}

export default AutomationRecorder;
