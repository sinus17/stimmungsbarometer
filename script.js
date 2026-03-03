class Stimmungsbarometer {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.stream = null;
        this.isMeasuring = false;
        this.animationId = null;

        this.sensitivity = 5;
        this.smoothing = 0.5;
        this.calibrationValue = 0;

        this.smoothedVolume = 0;
        this.peakVolume = 0;
        this.peakDecay = 0.985;
        this.lastParticleTime = 0;
        this.prevRms = 0;

        // Statistik-Tracking
        this.minDb = Infinity;
        this.maxDb = -Infinity;
        this.dbSum = 0;
        this.dbCount = 0;

        // Waveform
        this.waveformCtx = null;
        this.timeDomainData = null;
        this.frequencyData = null;

        // Sound Trigger
        this.triggerMode = 'clap';
        this.triggerActive = false;
        this.triggerCooldown = false;
        this.triggerDuration = 1500;
        this.triggerSensitivity = 8;
        this.triggerTimeout = null;
        this.customFreqMin = 500;
        this.customFreqMax = 2000;
        this.triggerPresets = {
            clap:      { type: 'impulse', minFreq: 200,  maxFreq: 8000 },
            whistle:   { type: 'tonal',   minFreq: 1000, maxFreq: 3000 },
            bass:      { type: 'band',    minFreq: 50,   maxFreq: 200  },
            highpitch: { type: 'band',    minFreq: 3000, maxFreq: 8000 },
            voice:     { type: 'band',    minFreq: 300,  maxFreq: 3000 },
            custom:    { type: 'band',    minFreq: 500,  maxFreq: 2000 },
        };

        this.initElements();
        this.initCanvas();
        this.bindEvents();
    }

    initElements() {
        this.canvas = document.getElementById('waveformCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.pegelFill = document.getElementById('pegelFill');
        this.pegelPeak = document.getElementById('pegelPeak');
        this.particles = document.getElementById('particles');

        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.settingsBtn = document.getElementById('settingsBtn');
        this.settingsOverlay = document.getElementById('settingsOverlay');
        this.settingsClose = document.getElementById('settingsClose');

        this.sensitivitySlider = document.getElementById('sensitivitySlider');
        this.sensitivityValue = document.getElementById('sensitivityValue');

        this.statsOverlay = document.getElementById('statsOverlay');
        this.statsClose = document.getElementById('statsClose');
        this.statsMood = document.getElementById('statsMood');
        this.statsMin = document.getElementById('statsMin');
        this.statsMax = document.getElementById('statsMax');
        this.statsAvg = document.getElementById('statsAvg');
    }

    initCanvas() {
        const resize = () => {
            const rect = this.canvas.getBoundingClientRect();
            this.canvas.width = rect.width;
            this.canvas.height = rect.height;
        };
        resize();
        window.addEventListener('resize', resize);
    }

    bindEvents() {
        this.startBtn.addEventListener('click', () => this.startMeasurement());
        this.stopBtn.addEventListener('click', () => this.stopMeasurement());

        this.settingsBtn.addEventListener('click', () => {
            this.settingsOverlay.style.display = 'flex';
        });
        this.settingsClose.addEventListener('click', () => {
            this.settingsOverlay.style.display = 'none';
        });
        this.settingsOverlay.addEventListener('click', (e) => {
            if (e.target === this.settingsOverlay) {
                this.settingsOverlay.style.display = 'none';
            }
        });

        this.sensitivitySlider.addEventListener('input', (e) => {
            this.sensitivity = parseInt(e.target.value);
            this.sensitivityValue.textContent = this.sensitivity;
        });

        this.statsClose.addEventListener('click', () => {
            this.statsOverlay.style.display = 'none';
        });
        this.statsOverlay.addEventListener('click', (e) => {
            if (e.target === this.statsOverlay) {
                this.statsOverlay.style.display = 'none';
            }
        });
    }

    async startMeasurement() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
            });

            this.microphone = this.audioContext.createMediaStreamSource(this.stream);
            
            // Hochpass-Filter um tiefe Frequenzen (Stoßgeräusche) herauszufiltern
            this.highpassFilter = this.audioContext.createBiquadFilter();
            this.highpassFilter.type = 'highpass';
            this.highpassFilter.frequency.value = 80; // Frequenzen unter 80 Hz filtern
            this.highpassFilter.Q.value = 0.7;
            
            // Tiefpass-Filter um sehr hohe Frequenzen zu begrenzen
            this.lowpassFilter = this.audioContext.createBiquadFilter();
            this.lowpassFilter.type = 'lowpass';
            this.lowpassFilter.frequency.value = 3000; // Frequenzen über 3000 Hz filtern
            this.lowpassFilter.Q.value = 0.7;
            
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this.analyser.smoothingTimeConstant = 0.3;
            
            // Audio-Kette: Mikrofon -> Hochpass -> Tiefpass -> Analyser
            this.microphone.connect(this.highpassFilter);
            this.highpassFilter.connect(this.lowpassFilter);
            this.lowpassFilter.connect(this.analyser);

            this.timeDomainData = new Float32Array(this.analyser.fftSize);
            this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);

            this.isMeasuring = true;
            this.startBtn.disabled = true;
            this.stopBtn.disabled = false;

            // Statistik zurücksetzen
            this.minDb = Infinity;
            this.maxDb = -Infinity;
            this.dbSum = 0;
            this.dbCount = 0;

            this.measureLoop();
        } catch (err) {
            console.error(err);
            alert('Mikrofon nicht verfügbar.');
        }
    }

    stopMeasurement() {
        this.isMeasuring = false;
        if (this.animationId) cancelAnimationFrame(this.animationId);
        if (this.microphone) this.microphone.disconnect();
        if (this.stream) this.stream.getTracks().forEach(t => t.stop());
        if (this.audioContext) this.audioContext.close();

        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        this.smoothedVolume = 0;
        this.peakVolume = 0;
        this.triggerActive = false;
        this.pegelFill.style.height = '0%';
        this.pegelPeak.style.bottom = '0%';
        this.drawIdle();

        // Statistik anzeigen
        this.showStats();
    }

    measureLoop() {
        if (!this.isMeasuring) return;

        this.analyser.getFloatTimeDomainData(this.timeDomainData);
        this.analyser.getByteFrequencyData(this.frequencyData);

        let sumSq = 0;
        for (let i = 0; i < this.timeDomainData.length; i++) {
            sumSq += this.timeDomainData[i] * this.timeDomainData[i];
        }
        const rms = Math.sqrt(sumSq / this.timeDomainData.length);

        // Invertierte Empfindlichkeit: 1 = sehr empfindlich, 10 = wenig empfindlich
        const sensitivityMultiplier = 11 - this.sensitivity; // 1->10, 10->1
        const rawVol = Math.min(100, rms * 100 * sensitivityMultiplier);
        const calibrated = Math.max(0, rawVol - this.calibrationValue);
        this.smoothedVolume = this.smoothedVolume * this.smoothing + calibrated * (1 - this.smoothing);

        // dB-Wert berechnen und tracken
        const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
        if (db > -Infinity) {
            this.minDb = Math.min(this.minDb, db);
            this.maxDb = Math.max(this.maxDb, db);
            this.dbSum += db;
            this.dbCount++;
        }

        if (this.smoothedVolume > this.peakVolume) {
            this.peakVolume = this.smoothedVolume;
        } else {
            this.peakVolume *= this.peakDecay;
        }

        this.checkSoundTrigger(rms);

        let vol = this.triggerActive ? 100 : this.smoothedVolume;
        if (this.triggerActive) this.peakVolume = 100;

        this.drawWaveform(vol);
        this.updatePegel(vol);

        this.prevRms = rms;
        this.animationId = requestAnimationFrame(() => this.measureLoop());
    }

    drawIdle() {
        const w = this.canvas.width;
        const h = this.canvas.height;
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, w, h);

        // Subtiles Gitter
        this.ctx.strokeStyle = '#0a1a0a';
        this.ctx.lineWidth = 0.5;
        for (let y = 0; y < h; y += 40) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(w, y);
            this.ctx.stroke();
        }
        for (let x = 0; x < w; x += 40) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, h);
            this.ctx.stroke();
        }
    }

    drawWaveform(volume) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        const ctx = this.ctx;

        // Hintergrund mit leichtem Fade
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        ctx.fillRect(0, 0, w, h);

        // Subtiles Gitter - zentriert auf Mittellinie
        ctx.strokeStyle = '#0a1a0a';
        ctx.lineWidth = 0.5;
        const centerY = h / 2;
        const gridSpacing = 40;
        
        // Linien nach oben von der Mitte
        for (let y = centerY; y >= 0; y -= gridSpacing) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
        // Linien nach unten von der Mitte
        for (let y = centerY + gridSpacing; y <= h; y += gridSpacing) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Farbe basierend auf Lautstärke
        let color;
        if (this.triggerActive) {
            color = '#ff0000';
        } else if (volume < 20) {
            color = '#00ff00';
        } else if (volume < 50) {
            color = '#88ff00';
        } else if (volume < 75) {
            color = '#ffff00';
        } else {
            color = '#ff4400';
        }

        // Glow-Effekt - reduziert für analogeren Look
        const glowIntensity = Math.min(15, volume * 0.2);
        ctx.shadowColor = color;
        ctx.shadowBlur = glowIntensity;

        // Wellenform - feiner und analoger
        ctx.strokeStyle = color;
        ctx.lineWidth = this.triggerActive ? 2.5 : 1.2;
        ctx.beginPath();

        const step = Math.ceil(this.timeDomainData.length / w);
        const sensitivityMultiplier = 11 - this.sensitivity;
        const amp = h * 0.8 * (sensitivityMultiplier / 5);

        for (let i = 0; i < w; i++) {
            const idx = i * step;
            const val = this.timeDomainData[idx] || 0;
            const y = h / 2 + val * amp;
            if (i === 0) ctx.moveTo(i, y);
            else ctx.lineTo(i, y);
        }
        ctx.stroke();

        // Shadow reset
        ctx.shadowBlur = 0;

        // Bei Trigger: roten Rand-Effekt
        if (this.triggerActive) {
            const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h);
            grad.addColorStop(0, 'rgba(255,0,0,0)');
            grad.addColorStop(1, 'rgba(255,0,0,0.15)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
        }
    }

    updatePegel(volume) {
        const pct = Math.min(100, volume);
        this.pegelFill.style.height = pct + '%';

        // Glow dynamisch
        if (pct > 80) {
            this.pegelFill.style.boxShadow = `0 0 15px rgba(255, 0, 0, 0.8), inset 0 0 10px rgba(255, 0, 0, 0.3)`;
        } else if (pct > 50) {
            this.pegelFill.style.boxShadow = `0 0 10px rgba(255, 255, 0, 0.5)`;
        } else {
            this.pegelFill.style.boxShadow = `0 0 8px rgba(0, 255, 0, 0.4)`;
        }

        // Peak
        const peakPct = Math.min(100, this.peakVolume);
        this.pegelPeak.style.bottom = peakPct + '%';
    }


    // ========================
    // Sound Trigger
    // ========================

    checkSoundTrigger(currentRms) {
        if (this.triggerMode === 'off' || this.triggerCooldown) return;

        const preset = this.triggerPresets[this.triggerMode];
        if (!preset) return;

        let triggered = false;

        if (preset.type === 'impulse') {
            const rmsJump = currentRms - this.prevRms;
            const threshold = 0.02 / (this.triggerSensitivity / 10);
            if (rmsJump > threshold) {
                const bandE = this.getBandEnergy(preset.minFreq, preset.maxFreq);
                const totalE = this.getTotalEnergy();
                if (totalE > 0 && (bandE / totalE) > 0.25) triggered = true;
            }
        } else if (preset.type === 'tonal') {
            const bandE = this.getBandEnergy(preset.minFreq, preset.maxFreq);
            const totalE = this.getTotalEnergy();
            const ratio = totalE > 0 ? bandE / totalE : 0;
            const threshold = 0.4 / (this.triggerSensitivity / 10);
            if (ratio > threshold && bandE > (5 / (this.triggerSensitivity / 5))) triggered = true;
        } else {
            const bandE = this.getBandEnergy(preset.minFreq, preset.maxFreq);
            const threshold = 15 / (this.triggerSensitivity / 5);
            if (bandE > threshold) triggered = true;
        }

        if (triggered) this.fireTrigger();
    }

    getBandEnergy(minFreq, maxFreq) {
        if (!this.frequencyData || !this.audioContext) return 0;
        const nyquist = this.audioContext.sampleRate / 2;
        const bins = this.frequencyData.length;
        const lo = Math.floor((minFreq / nyquist) * bins);
        const hi = Math.min(bins - 1, Math.ceil((maxFreq / nyquist) * bins));
        let sum = 0, count = 0;
        for (let i = lo; i <= hi; i++) { sum += this.frequencyData[i]; count++; }
        return count > 0 ? sum / count : 0;
    }

    getTotalEnergy() {
        if (!this.frequencyData) return 0;
        let sum = 0;
        for (let i = 0; i < this.frequencyData.length; i++) sum += this.frequencyData[i];
        return sum / this.frequencyData.length;
    }

    showStats() {
        if (this.dbCount === 0) return;

        const avgDb = this.dbSum / this.dbCount;
        const range = this.maxDb - this.minDb;

        // Stimmungs-Text basierend auf dB-Bereich - mehr Abstufungen im unteren Bereich
        let moodText = '';
        let moodColor = '#000080';

        if (range < 5) {
            moodText = 'Tote Hose';
            moodColor = '#999999';
        } else if (range < 10) {
            moodText = 'Sehr ruhig';
            moodColor = '#777777';
        } else if (range < 15) {
            moodText = 'Ruhig';
            moodColor = '#555555';
        } else if (range < 22) {
            moodText = 'Entspannt';
            moodColor = '#4a4a6a';
        } else if (range < 30) {
            moodText = 'Moderat';
            moodColor = '#000080';
        } else if (range < 40) {
            moodText = 'Angenehm';
            moodColor = '#0066aa';
        } else if (range < 52) {
            moodText = 'Lebhaft';
            moodColor = '#0088cc';
        } else if (range < 65) {
            moodText = 'Gute Stimmung';
            moodColor = '#00aa00';
        } else if (range < 80) {
            moodText = 'Sehr lebhaft';
            moodColor = '#ff8800';
        } else if (range < 100) {
            moodText = 'Ausgelassen!';
            moodColor = '#ff4400';
        } else {
            moodText = 'Extreme Stimmung!';
            moodColor = '#cc0000';
        }

        this.statsMood.textContent = moodText;
        this.statsMood.style.color = moodColor;
        this.statsMin.textContent = this.minDb.toFixed(1) + ' dB';
        this.statsMax.textContent = this.maxDb.toFixed(1) + ' dB';
        this.statsAvg.textContent = avgDb.toFixed(1) + ' dB';

        this.statsOverlay.style.display = 'flex';
    }

    fireTrigger() {
        if (this.triggerActive) return;
        this.triggerActive = true;
        this.triggerCooldown = true;

        const flash = document.createElement('div');
        flash.className = 'trigger-explosion';
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 400);

        for (let i = 0; i < 30; i++) {
            setTimeout(() => this.spawnParticles(100), i * 30);
        }

        if (this.triggerTimeout) clearTimeout(this.triggerTimeout);
        this.triggerTimeout = setTimeout(() => {
            this.triggerActive = false;
            setTimeout(() => { this.triggerCooldown = false; }, 500);
        }, this.triggerDuration);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new Stimmungsbarometer();
});

if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.addEventListener('DOMContentLoaded', () => {
        alert('Browser unterstützt kein Mikrofon. Bitte Chrome, Firefox oder Edge nutzen.');
        document.getElementById('startBtn').disabled = true;
    });
}
