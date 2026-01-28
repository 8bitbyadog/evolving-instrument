// Audio Engine - Web Audio API Implementation with Mastering Chain
import MasteringChain from './mastering.js';

class AudioEngine {
  constructor() {
    this.audioContext = null;
    this.masterGain = null;
    this.preMasterGain = null;  // For external connections (FX, visualizer)
    this.masteringChain = null; // Speaker protection
    this.activeOscillators = new Map();
    this.waveform = 'sine';
    this.attack = 0.01;
    this.decay = 0.1;
    this.sustain = 0.7;
    this.release = 0.3;
    this.delayNode = null;
    this.delayFeedback = null;
    this.filterNode = null;

    // Callback for note events (for UI pulse)
    this.onNoteCallback = null;
  }

  async init() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // Initialize mastering chain
    this.masteringChain = new MasteringChain(this.audioContext);
    this.masteringChain.init();

    // Pre-master gain (where external sources can connect)
    this.preMasterGain = this.audioContext.createGain();
    this.preMasterGain.gain.value = 1;

    // Synth master gain
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = 0.3;

    // Create synth effects chain
    this.filterNode = this.audioContext.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = 2000;

    this.delayNode = this.audioContext.createDelay();
    this.delayNode.delayTime.value = 0.3;

    this.delayFeedback = this.audioContext.createGain();
    this.delayFeedback.gain.value = 0.2; // Reduced feedback to prevent buildup

    // Delay feedback loop
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);

    // Synth chain: filter -> delay -> masterGain -> preMaster
    this.filterNode.connect(this.delayNode);
    this.delayNode.connect(this.masterGain);
    this.masterGain.connect(this.preMasterGain);

    // By default, connect preMaster to mastering chain
    // This can be intercepted by FX pad for processing
    this.preMasterGain.connect(this.masteringChain.getInput());

    // Resume context on user interaction
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  // Get pre-master node for external connections
  getPreMasterNode() {
    return this.preMasterGain;
  }

  // Get mastering chain input for routing
  getMasteringInput() {
    return this.masteringChain.getInput();
  }

  // Get mastering analyser for visualization
  getMasteringAnalyser() {
    return this.masteringChain.getAnalyser();
  }

  // Disconnect pre-master from mastering (for FX pad insertion)
  disconnectPreMaster() {
    this.preMasterGain.disconnect();
  }

  // Reconnect pre-master directly to mastering
  reconnectPreMaster() {
    this.preMasterGain.disconnect();
    this.preMasterGain.connect(this.masteringChain.getInput());
  }

  // Convert MIDI note number to frequency
  noteToFrequency(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }

  // Play a note with ADSR envelope
  playNote(note, velocity = 1.0) {
    if (!this.audioContext) return;

    const frequency = this.noteToFrequency(note);
    const now = this.audioContext.currentTime;

    // Create oscillator
    const oscillator = this.audioContext.createOscillator();
    oscillator.type = this.waveform;
    oscillator.frequency.value = frequency;

    // Create gain node for ADSR envelope
    const gainNode = this.audioContext.createGain();
    gainNode.gain.value = 0;

    // Connect oscillator -> gain -> filter -> effects -> master
    oscillator.connect(gainNode);
    gainNode.connect(this.filterNode);

    // ADSR Envelope
    // Attack
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(velocity * 0.5, now + this.attack); // Reduced max level

    // Decay to Sustain
    gainNode.gain.linearRampToValueAtTime(
      velocity * this.sustain * 0.5,
      now + this.attack + this.decay
    );

    oscillator.start(now);

    // Store active oscillator
    this.activeOscillators.set(note, { osc: oscillator, gain: gainNode });

    // Trigger note callback (for UI pulse)
    if (this.onNoteCallback) {
      this.onNoteCallback(note, 'on');
    }

    return note;
  }

  // Stop a note with release envelope
  stopNote(note) {
    if (!this.activeOscillators.has(note)) return;

    const { osc, gain } = this.activeOscillators.get(note);
    const now = this.audioContext.currentTime;

    // Release
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + this.release);

    // Stop oscillator after release
    osc.stop(now + this.release);

    // Clean up
    this.activeOscillators.delete(note);

    // Trigger note callback
    if (this.onNoteCallback) {
      this.onNoteCallback(note, 'off');
    }
  }

  // Stop all notes
  stopAllNotes() {
    const notes = Array.from(this.activeOscillators.keys());
    notes.forEach(note => this.stopNote(note));
  }

  // Set waveform type
  setWaveform(type) {
    this.waveform = type;
  }

  // Set filter cutoff
  setFilterCutoff(frequency) {
    if (this.filterNode) {
      this.filterNode.frequency.value = frequency;
    }
  }

  // Set delay time
  setDelayTime(time) {
    if (this.delayNode) {
      this.delayNode.delayTime.value = time;
    }
  }

  // Set master volume (through mastering chain)
  setMasterVolume(volume) {
    if (this.masteringChain) {
      this.masteringChain.setMasterVolume(volume);
    }
  }

  // Set synth level (before mastering)
  setSynthLevel(level) {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, level));
    }
  }

  // Set ADSR parameters
  setADSR(attack, decay, sustain, release) {
    this.attack = attack;
    this.decay = decay;
    this.sustain = sustain;
    this.release = release;
  }

  // Set callback for note events
  setNoteCallback(callback) {
    this.onNoteCallback = callback;
  }
}

export default AudioEngine;
