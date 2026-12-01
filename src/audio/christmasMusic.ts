/**
 * Sanfte Weihnachtsmelodie („O Tannenbaum“) als prozedurale Web-Audio-Spieluhr.
 * Läuft komplett ohne externe MP3/OGG-Dateien (keine 404-Fehler) und reagiert
 * nahtlos auf Stummschaltung sowie Browser-Autoplay-Richtlinien.
 */

interface NoteStep {
  freq: number | null; // null = Pause
  beats: number;
  bassFreq?: number;
}

// Frequenzen in Hz (G-Dur / F-Dur angenehme Spieluhr-Lage)
const NOTE: Record<string, number> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  C3: 130.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
};

// "O Tannenbaum" Arrangement (3/4-Takt, sanftes Tempo)
const MELODY: NoteStep[] = [
  { freq: NOTE.C4, beats: 1, bassFreq: NOTE.F3 },
  { freq: NOTE.F4, beats: 1.5, bassFreq: NOTE.F3 },
  { freq: NOTE.F4, beats: 0.5 },
  { freq: NOTE.F4, beats: 2, bassFreq: NOTE.C3 },
  { freq: NOTE.G4, beats: 1 },
  { freq: NOTE.A4, beats: 1.5, bassFreq: NOTE.F3 },
  { freq: NOTE.A4, beats: 0.5 },
  { freq: NOTE.A4, beats: 2, bassFreq: NOTE.A3 },
  { freq: NOTE.A4, beats: 1 },
  { freq: NOTE.G4, beats: 1, bassFreq: NOTE.G3 },
  { freq: NOTE.A4, beats: 1 },
  { freq: NOTE.Bb4, beats: 2, bassFreq: NOTE.Bb3 },
  { freq: NOTE.E4, beats: 1, bassFreq: NOTE.C3 },
  { freq: NOTE.G4, beats: 1.5 },
  { freq: NOTE.F4, beats: 2.5, bassFreq: NOTE.F3 },

  // Zweite Strophe / Brücke
  { freq: NOTE.C5, beats: 0.75, bassFreq: NOTE.C3 },
  { freq: NOTE.C5, beats: 0.25 },
  { freq: NOTE.A4, beats: 1 },
  { freq: NOTE.D5, beats: 1.5, bassFreq: NOTE.Bb3 },
  { freq: NOTE.C5, beats: 0.5 },
  { freq: NOTE.C5, beats: 1, bassFreq: NOTE.F3 },
  { freq: NOTE.Bb4, beats: 1.5 },
  { freq: NOTE.Bb4, beats: 0.5 },
  { freq: NOTE.Bb4, beats: 1.5, bassFreq: NOTE.G3 },
  { freq: NOTE.G4, beats: 0.5 },
  { freq: NOTE.C5, beats: 1.5, bassFreq: NOTE.C3 },
  { freq: NOTE.Bb4, beats: 0.5 },
  { freq: NOTE.Bb4, beats: 1 },
  { freq: NOTE.A4, beats: 2, bassFreq: NOTE.F3 },

  // Ausklang zurück zur Melodie
  { freq: NOTE.C4, beats: 1 },
  { freq: NOTE.F4, beats: 1.5, bassFreq: NOTE.F3 },
  { freq: NOTE.F4, beats: 0.5 },
  { freq: NOTE.F4, beats: 2, bassFreq: NOTE.C3 },
  { freq: NOTE.G4, beats: 1 },
  { freq: NOTE.A4, beats: 1.5, bassFreq: NOTE.F3 },
  { freq: NOTE.A4, beats: 0.5 },
  { freq: NOTE.A4, beats: 2, bassFreq: NOTE.A3 },
  { freq: NOTE.A4, beats: 1 },
  { freq: NOTE.G4, beats: 1, bassFreq: NOTE.G3 },
  { freq: NOTE.A4, beats: 1 },
  { freq: NOTE.Bb4, beats: 2, bassFreq: NOTE.Bb3 },
  { freq: NOTE.E4, beats: 1, bassFreq: NOTE.C3 },
  { freq: NOTE.G4, beats: 1.5 },
  { freq: NOTE.F4, beats: 3.5, bassFreq: NOTE.F3 },
];

export class ChristmasMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private muted = false;
  private tempPaused = false;
  private running = false;
  private timerId: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;
  private readonly beatDuration = 0.54; // ~111 BPM sanfter Walzer
  private readonly baseGain = 0.32;
  private unlockHandler: (() => void) | null = null;

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.initAudioContext();
    this.tryResumeAndSchedule();
    this.attachFirstInteractionUnlock();
  }

  private initAudioContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.muted || this.tempPaused ? 0 : this.baseGain;

    // Sanftes Spieluhr-Echo für räumliche Wärme
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 2100;

    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(master);

    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.delayNode = delay;
  }

  private attachFirstInteractionUnlock(): void {
    if (this.unlockHandler) return;
    const unlock = () => {
      if (!this.ctx) this.initAudioContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          if (this.ctx && this.ctx.state === 'running') {
            this.nextNoteTime = this.ctx.currentTime + 0.03;
            if (this.running && this.timerId === null) {
              this.scheduleLoop();
            }
            this.detachFirstInteractionUnlock();
          }
        });
      } else if (this.ctx && this.ctx.state === 'running') {
        this.detachFirstInteractionUnlock();
      }
    };
    this.unlockHandler = unlock;
    window.addEventListener('click', unlock, { passive: true, capture: true });
    window.addEventListener('pointerdown', unlock, { passive: true, capture: true });
    window.addEventListener('touchend', unlock, { passive: true, capture: true });
    window.addEventListener('keydown', unlock, { passive: true, capture: true });
  }

  private detachFirstInteractionUnlock(): void {
    if (!this.unlockHandler) return;
    window.removeEventListener('click', this.unlockHandler, { capture: true });
    window.removeEventListener('pointerdown', this.unlockHandler, { capture: true });
    window.removeEventListener('touchend', this.unlockHandler, { capture: true });
    window.removeEventListener('keydown', this.unlockHandler, { capture: true });
    this.unlockHandler = null;
  }

  private tryResumeAndSchedule(): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Browser erwartet erste Nutzerinteraktion; Unlock-Listener übernimmt das.
      });
    }
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.scheduleLoop();
  }

  private scheduleLoop = (): void => {
    if (!this.running || !this.ctx) return;

    if (this.ctx.state === 'running') {
      while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
        const step = MELODY[this.stepIndex];
        this.playStep(step, this.nextNoteTime);
        this.nextNoteTime += step.beats * this.beatDuration;
        this.stepIndex = (this.stepIndex + 1) % MELODY.length;
      }
    } else {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }

    this.timerId = window.setTimeout(this.scheduleLoop, 80);
  };

  private playStep(step: NoteStep, startTime: number): void {
    if (!this.ctx || !this.masterGain || this.muted || this.tempPaused) return;

    const dur = Math.max(0.25, step.beats * this.beatDuration);
    if (step.freq) {
      this.triggerCelestaVoice(step.freq, startTime, dur * 1.15, 0.34);
    }
    if (step.bassFreq) {
      this.triggerBassPad(step.bassFreq, startTime, dur * 1.4, 0.14);
    }
  }

  private triggerCelestaVoice(
    freq: number,
    time: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, time);
    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, time);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + duration);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);

    gain.connect(this.masterGain);
    if (this.delayNode) {
      gain.connect(this.delayNode);
    }

    osc.start(time);
    overtone.start(time);
    osc.stop(time + duration + 0.05);
    overtone.stop(time + duration + 0.05);
  }

  private triggerBassPad(
    freq: number,
    time: number,
    duration: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  public playDoorOpenChime(): void {
    if (this.muted) return;
    this.initAudioContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    this.triggerCelestaVoice(NOTE.F5, now, 0.55, 0.26);
    this.triggerCelestaVoice(NOTE.A4 * 2, now + 0.08, 0.7, 0.22);
  }

  public playLockedFeedback(): void {
    if (this.muted) return;
    this.initAudioContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.12);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private syncGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const active = !this.muted && !this.tempPaused;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(active ? this.baseGain : 0, now, 0.05);
    if (active && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
  }

  public setTemporarilyPaused(paused: boolean): void {
    this.tempPaused = paused;
    this.syncGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    this.running = false;
    this.detachFirstInteractionUnlock();
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
