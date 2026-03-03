class Stimmungsbarometer {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.microphone = null;
        this.stream = null;
        this.isMeasuring = false;
        this.animationId = null;

        // Höhere Empfindlichkeit als Standard
        this.sensitivity = 8;
        this.smoothing = 0.5;
        this.calibrationValue = 0;

        // Niedrigere Schwellenwerte = sensiblerer Ausschlag
        this.thresholds = {
            calm: 15,
            normal: 35,
            excited: 60
        };

        // Zustandsdaten
        this.currentVolume = 0;
        this.smoothedVolume = 0;
        this.peakVolume = 0;
        this.peakDecay = 0.98;
        this.history = [];
        this.maxHistory = 80;
        this.lastParticleTime = 0;

        // Waveform
        this.waveformCtx = null;
        this.timeDomainData = null;

        // Sound Trigger System
        this.triggerMode = 'clap'; // clap, whistle, bass, highpitch, voice, custom, off
        this.triggerActive = false;
        this.triggerCooldown = false;
        this.triggerDuration = 1500;
        this.triggerSensitivity = 8;
        this.triggerTimeout = null;
        this.frequencyData = null;
        this.customFreqMin = 500;
        this.customFreqMax = 2000;
        this.prevRms = 0; // For clap detection (sudden onset)
        this.triggerPresets = {
            clap:      { type: 'impulse', minFreq: 200,  maxFreq: 8000, label: 'Breitband-Impuls (Klatschen)' },
            whistle:   { type: 'tonal',   minFreq: 1000, maxFreq: 3000, label: 'Tonaler Bereich (Pfeifen)' },
            bass:      { type: 'band',    minFreq: 50,   maxFreq: 200,  label: 'Tiefer Bass (50-200 Hz)' },
            highpitch: { type: 'band',    minFreq: 3000, maxFreq: 8000, label: 'Hoher Ton (3000-8000 Hz)' },
            voice:     { type: 'band',    minFreq: 300,  maxFreq: 3000, label: 'Stimme/Schrei (300-3000 Hz)' },
            custom:    { type: 'band',    minFreq: 500,  maxFreq: 2000, label: 'Benutzerdefiniert' },
        };

        this.initializeElements();
        this.bindEvents();
        this.initHistory();
        this.initWaveform();
        this.updateSystemTime();
        this.startClock();
    }

    initializeElements() {
        this.desktop = document.getElementById('desktop');
        this.particles = document.getElementById('particles');
        this.moodFace = document.getElementById('moodFace');
        this.moodText = document.getElementById('moodText');
        this.moodEmoji = document.getElementById('moodEmoji');
        this.moodDisplay = document.getElementById('moodDisplay');
        this.mouth = document.getElementById('mouth');
        this.leftBrow = document.getElementById('leftBrow');
        this.rightBrow = document.getElementById('rightBrow');
        this.leftCheek = document.getElementById('leftCheek');
        this.rightCheek = document.getElementById('rightCheek');
        this.eyeLeft = document.getElementById('eyeLeft');
        this.eyeRight = document.getElementById('eyeRight');
        this.volumeText = document.getElementById('volumeText');
        this.peakText = document.getElementById('peakText');
        this.statusText = document.getElementById('statusText');
        this.timeText = document.getElementById('timeText');
        this.sensitivityDisplay = document.getElementById('sensitivityDisplay');
        this.micIcon = document.getElementById('micIcon');
        this.vuSegments = document.querySelectorAll('.vu-segment');
        this.historyBars = document.getElementById('historyBars');

        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.calibrateBtn = document.getElementById('calibrateBtn');

        this.sensitivitySlider = document.getElementById('sensitivitySlider');
        this.sensitivityValue = document.getElementById('sensitivityValue');
        this.smoothingSlider = document.getElementById('smoothingSlider');
        this.smoothingValue = document.getElementById('smoothingValue');
        this.calmThreshold = document.getElementById('calmThreshold');
        this.normalThreshold = document.getElementById('normalThreshold');
        this.excitedThreshold = document.getElementById('excitedThreshold');

        // Trigger elements
        this.triggerSection = document.getElementById('triggerSection');
        this.triggerIndicator = document.getElementById('triggerIndicator');
        this.triggerStatusText = document.getElementById('triggerStatusText');
        this.triggerTypeName = document.getElementById('triggerTypeName');
        this.triggerFreqInfo = document.getElementById('triggerFreqInfo');
        this.triggerPresetSelect = document.getElementById('triggerPreset');
        this.triggerSensSlider = document.getElementById('triggerSensitivity');
        this.triggerSensValueEl = document.getElementById('triggerSensValue');
        this.triggerDurationInput = document.getElementById('triggerDuration');
        this.customFreqGroup = document.getElementById('customFreqGroup');
        this.customFreqMinInput = document.getElementById('customFreqMin');
        this.customFreqMaxInput = document.getElementById('customFreqMax');

        this.mainWindow = document.getElementById('mainWindow');
        this.settingsWindow = document.getElementById('settingsWindow');
        this.mainTaskbar = document.getElementById('mainTaskbar');
    }

    bindEvents() {
        this.startBtn.addEventListener('click', () => this.startMeasurement());
        this.stopBtn.addEventListener('click', () => this.stopMeasurement());
        this.calibrateBtn.addEventListener('click', () => this.calibrate());

        this.sensitivitySlider.addEventListener('input', (e) => {
            this.sensitivity = parseInt(e.target.value);
            this.sensitivityValue.textContent = this.sensitivity;
            this.sensitivityDisplay.textContent = `Sens: ${this.sensitivity}`;
        });

        this.smoothingSlider.addEventListener('input', (e) => {
            this.smoothing = parseInt(e.target.value) / 100;
            this.smoothingValue.textContent = this.smoothing.toFixed(2);
        });

        this.calmThreshold.addEventListener('change', (e) => {
            this.thresholds.calm = parseInt(e.target.value);
        });
        this.normalThreshold.addEventListener('change', (e) => {
            this.thresholds.normal = parseInt(e.target.value);
        });
        this.excitedThreshold.addEventListener('change', (e) => {
            this.thresholds.excited = parseInt(e.target.value);
        });

        // Trigger-Einstellungen
        this.triggerPresetSelect.addEventListener('change', (e) => {
            this.triggerMode = e.target.value;
            this.updateTriggerUI();
        });

        this.triggerSensSlider.addEventListener('input', (e) => {
            this.triggerSensitivity = parseInt(e.target.value);
            this.triggerSensValueEl.textContent = this.triggerSensitivity;
        });

        this.triggerDurationInput.addEventListener('change', (e) => {
            this.triggerDuration = parseInt(e.target.value);
        });

        this.customFreqMinInput.addEventListener('change', (e) => {
            this.customFreqMin = parseInt(e.target.value);
            this.triggerPresets.custom.minFreq = this.customFreqMin;
        });

        this.customFreqMaxInput.addEventListener('change', (e) => {
            this.customFreqMax = parseInt(e.target.value);
            this.triggerPresets.custom.maxFreq = this.customFreqMax;
        });

        // Fenstersteuerung
        document.querySelectorAll('.title-bar-controls button').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const win = e.target.closest('.window');
                if (e.target.textContent === '×' || e.target.textContent === '_') {
                    win.style.display = 'none';
                }
            });
        });

        this.mainTaskbar.addEventListener('click', () => {
            this.mainWindow.style.display = this.mainWindow.style.display === 'none' ? 'block' : 'none';
        });

        document.getElementById('startMenuBtn').addEventListener('click', () => {
            this.settingsWindow.style.display = this.settingsWindow.style.display === 'none' ? 'block' : 'none';
        });

        this.makeWindowsDraggable();
    }

    makeWindowsDraggable() {
        document.querySelectorAll('.window').forEach(win => {
            const titleBar = win.querySelector('.title-bar');
            let isDragging = false;
            let startX, startY, origLeft, origTop;

            titleBar.addEventListener('mousedown', (e) => {
                if (e.target.tagName === 'BUTTON') return;
                isDragging = true;
                const rect = win.getBoundingClientRect();
                startX = e.clientX;
                startY = e.clientY;
                origLeft = rect.left;
                origTop = rect.top;
                win.style.transform = 'none';
                win.style.left = origLeft + 'px';
                win.style.top = origTop + 'px';
            });

            document.addEventListener('mousemove', (e) => {
                if (!isDragging) return;
                e.preventDefault();
                win.style.left = (origLeft + e.clientX - startX) + 'px';
                win.style.top = (origTop + e.clientY - startY) + 'px';
            });

            document.addEventListener('mouseup', () => {
                isDragging = false;
            });
        });
    }

    initHistory() {
        this.historyBars.innerHTML = '';
        for (let i = 0; i < this.maxHistory; i++) {
            const bar = document.createElement('div');
            bar.className = 'history-bar';
            bar.style.height = '1px';
            this.historyBars.appendChild(bar);
        }
    }

    initWaveform() {
        const canvas = document.getElementById('waveformCanvas');
        this.waveformCtx = canvas.getContext('2d');
    }

    async startMeasurement() {
        try {
            this.statusText.textContent = 'Initialisiere Mikrofon...';

            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();

            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false
                }
            });

            this.microphone = this.audioContext.createMediaStreamSource(this.stream);
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this.analyser.smoothingTimeConstant = 0.3;

            this.microphone.connect(this.analyser);

            this.timeDomainData = new Float32Array(this.analyser.fftSize);
            this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);

            this.isMeasuring = true;
            this.startBtn.disabled = true;
            this.stopBtn.disabled = false;
            this.statusText.textContent = 'Messung läuft...';
            this.micIcon.classList.add('recording');

            this.measureLoop();

        } catch (error) {
            console.error('Fehler beim Mikrofonzugriff:', error);
            this.statusText.textContent = 'Fehler: Mikrofon nicht verfügbar';
            alert('Mikrofonzugriff wurde verweigert oder nicht verfügbar.');
        }
    }

    stopMeasurement() {
        this.isMeasuring = false;

        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }

        if (this.microphone) this.microphone.disconnect();
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
        }
        if (this.audioContext) this.audioContext.close();

        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        this.statusText.textContent = 'Messung gestoppt';
        this.micIcon.classList.remove('recording');

        this.resetVisuals();
    }

    resetVisuals() {
        this.smoothedVolume = 0;
        this.peakVolume = 0;
        this.updateVU(0);
        this.updateFace(0);
        this.volumeText.textContent = '0%';
        this.peakText.textContent = 'Peak: 0%';
        this.moodText.textContent = 'Neutral';
        this.moodEmoji.textContent = '';
        this.desktop.style.backgroundColor = '#008080';
        this.mainWindow.classList.remove('shake');
        this.mainWindow.classList.remove('mega-shake');
        this.triggerActive = false;
        this.triggerSection.classList.remove('triggered');
        this.triggerIndicator.className = 'trigger-indicator';
        this.triggerStatusText.textContent = 'Wartet auf Sound...';
    }

    measureLoop() {
        if (!this.isMeasuring) return;

        // RMS-basierte Lautstärke (viel sensibler als Frequenzdurchschnitt)
        this.analyser.getFloatTimeDomainData(this.timeDomainData);

        let sumSquares = 0;
        for (let i = 0; i < this.timeDomainData.length; i++) {
            sumSquares += this.timeDomainData[i] * this.timeDomainData[i];
        }
        const rms = Math.sqrt(sumSquares / this.timeDomainData.length);

        // RMS zu Prozent konvertieren mit Empfindlichkeitsskalierung
        // RMS ist typisch 0.0 - 0.5 für normale Sprache
        const rawVolume = Math.min(100, rms * 100 * this.sensitivity);
        const calibrated = Math.max(0, rawVolume - this.calibrationValue);

        // Smoothing
        this.smoothedVolume = this.smoothedVolume * this.smoothing + calibrated * (1 - this.smoothing);

        // Peak tracking mit langsamem Abfall
        if (this.smoothedVolume > this.peakVolume) {
            this.peakVolume = this.smoothedVolume;
        } else {
            this.peakVolume *= this.peakDecay;
        }

        // Sound-Trigger prüfen
        this.analyser.getByteFrequencyData(this.frequencyData);
        this.checkSoundTrigger(rms);

        // Bei aktivem Trigger: Lautstärke auf 100% boosten
        let displayVolume = this.smoothedVolume;
        if (this.triggerActive) {
            displayVolume = 100;
            this.peakVolume = 100;
        }

        // Alles aktualisieren
        this.updateVU(displayVolume);
        this.updateFace(displayVolume);
        this.updateWaveform();
        this.updateHistory(displayVolume);
        this.updateDesktopColor(displayVolume);
        this.spawnParticles(displayVolume);
        this.updateTimer();

        this.volumeText.textContent = Math.round(displayVolume) + '%';
        this.peakText.textContent = 'Peak: ' + Math.round(this.peakVolume) + '%';

        // Shake bei hoher Lautstärke oder Trigger
        if (this.triggerActive) {
            this.mainWindow.classList.add('mega-shake');
            this.mainWindow.classList.remove('shake');
        } else if (displayVolume > 75) {
            this.mainWindow.classList.add('shake');
            this.mainWindow.classList.remove('mega-shake');
        } else {
            this.mainWindow.classList.remove('shake');
            this.mainWindow.classList.remove('mega-shake');
        }

        this.prevRms = rms;

        this.animationId = requestAnimationFrame(() => this.measureLoop());
    }

    updateVU(volume) {
        const totalSegments = this.vuSegments.length;
        const activeCount = Math.round((volume / 100) * totalSegments);
        const peakIndex = Math.min(totalSegments - 1, Math.round((this.peakVolume / 100) * totalSegments));

        this.vuSegments.forEach((seg, i) => {
            seg.className = 'vu-segment';

            if (i < activeCount) {
                if (i < totalSegments * 0.5) {
                    seg.classList.add('active-green');
                } else if (i < totalSegments * 0.7) {
                    seg.classList.add('active-yellow');
                } else if (i < totalSegments * 0.85) {
                    seg.classList.add('active-orange');
                } else {
                    seg.classList.add('active-red');
                }
            }

            if (i === peakIndex && this.peakVolume > 2) {
                seg.classList.add('peak');
            }
        });
    }

    updateFace(volume) {
        const v = volume;

        // Gesichtsgröße dynamisch skalieren
        const scale = 1 + (v / 100) * 0.3;
        this.moodFace.style.transform = `scale(${scale})`;

        // Mund dynamisch formen
        if (v < this.thresholds.calm) {
            // Ruhig - gerader/leicht trauriger Mund
            this.mouth.style.width = '30px';
            this.mouth.style.height = '3px';
            this.mouth.style.borderRadius = '2px';
            this.mouth.style.bottom = '22px';
            this.moodFace.style.backgroundColor = '#c0c0c0';
            this.moodFace.style.boxShadow = 'none';
            this.moodText.textContent = 'Ruhig';
            this.moodText.style.color = '#808080';
            this.moodEmoji.textContent = '(-_-)';
            this.leftBrow.style.transform = 'rotate(0deg)';
            this.rightBrow.style.transform = 'rotate(0deg)';
            this.leftCheek.style.background = 'rgba(255,100,100,0)';
            this.rightCheek.style.background = 'rgba(255,100,100,0)';
        } else if (v < this.thresholds.normal) {
            // Normal - leichtes Lächeln
            const smile = ((v - this.thresholds.calm) / (this.thresholds.normal - this.thresholds.calm));
            this.mouth.style.width = (30 + smile * 20) + 'px';
            this.mouth.style.height = (3 + smile * 8) + 'px';
            this.mouth.style.borderRadius = '0 0 20px 20px';
            this.mouth.style.bottom = '20px';
            this.moodFace.style.backgroundColor = '#ffff00';
            this.moodFace.style.boxShadow = `0 0 ${v * 0.3}px rgba(255,255,0,0.3)`;
            this.moodText.textContent = 'Normal';
            this.moodText.style.color = '#000080';
            this.moodEmoji.textContent = '(^_^)';
            this.leftBrow.style.transform = 'rotate(0deg)';
            this.rightBrow.style.transform = 'rotate(0deg)';
            this.leftCheek.style.background = `rgba(255,100,100,${smile * 0.3})`;
            this.rightCheek.style.background = `rgba(255,100,100,${smile * 0.3})`;
        } else if (v < this.thresholds.excited) {
            // Fröhlich - breites Lächeln
            const joy = ((v - this.thresholds.normal) / (this.thresholds.excited - this.thresholds.normal));
            this.mouth.style.width = (50 + joy * 20) + 'px';
            this.mouth.style.height = (11 + joy * 10) + 'px';
            this.mouth.style.borderRadius = '0 0 30px 30px';
            this.mouth.style.bottom = (20 - joy * 3) + 'px';
            this.moodFace.style.backgroundColor = '#00ff00';
            this.moodFace.style.boxShadow = `0 0 ${v * 0.5}px rgba(0,255,0,0.4)`;
            this.moodText.textContent = 'Fröhlich';
            this.moodText.style.color = '#008000';
            this.moodEmoji.textContent = '(^o^)';
            this.leftBrow.style.transform = `rotate(-${joy * 10}deg)`;
            this.rightBrow.style.transform = `rotate(${joy * 10}deg)`;
            this.leftCheek.style.background = 'rgba(255,100,100,0.5)';
            this.rightCheek.style.background = 'rgba(255,100,100,0.5)';
        } else {
            // Aufgeregt / Laut
            const intensity = Math.min(1, (v - this.thresholds.excited) / (100 - this.thresholds.excited));
            this.mouth.style.width = (70 + intensity * 10) + 'px';
            this.mouth.style.height = (21 + intensity * 10) + 'px';
            this.mouth.style.borderRadius = '50%';
            this.mouth.style.bottom = '15px';
            const r = Math.round(255);
            const g = Math.round(255 * (1 - intensity));
            this.moodFace.style.backgroundColor = `rgb(${r}, ${g}, 0)`;
            this.moodFace.style.boxShadow = `0 0 ${v}px rgba(255,0,0,0.6)`;
            this.moodText.textContent = v > 85 ? 'LAUT!' : 'Aufgeregt';
            this.moodText.style.color = '#ff0000';
            this.moodEmoji.textContent = v > 85 ? '(>o<)!!' : '(O_O)!';
            this.leftBrow.style.transform = `rotate(-${15 + intensity * 15}deg)`;
            this.rightBrow.style.transform = `rotate(${15 + intensity * 15}deg)`;
            this.leftBrow.style.top = (22 - intensity * 5) + 'px';
            this.rightBrow.style.top = (22 - intensity * 5) + 'px';
            this.leftCheek.style.background = `rgba(255,50,50,${0.5 + intensity * 0.5})`;
            this.rightCheek.style.background = `rgba(255,50,50,${0.5 + intensity * 0.5})`;
        }

        // Pupillengröße basierend auf Lautstärke
        const pupilSize = 6 + (v / 100) * 6;
        document.querySelectorAll('.pupil').forEach(p => {
            p.style.width = pupilSize + 'px';
            p.style.height = pupilSize + 'px';
        });

        // Augengröße
        const eyeScale = 1 + (v / 100) * 0.4;
        this.eyeLeft.style.transform = `scale(${eyeScale})`;
        this.eyeRight.style.transform = `scale(${eyeScale})`;
    }

    updateWaveform() {
        const canvas = document.getElementById('waveformCanvas');
        const ctx = this.waveformCtx;
        const w = canvas.width;
        const h = canvas.height;

        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        // Gitter
        ctx.strokeStyle = '#003300';
        ctx.lineWidth = 0.5;
        for (let y = 0; y < h; y += 10) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Wellenform zeichnen
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 1.5;
        ctx.beginPath();

        const step = Math.ceil(this.timeDomainData.length / w);
        for (let i = 0; i < w; i++) {
            const idx = i * step;
            const val = this.timeDomainData[idx] || 0;
            const y = (val * h * this.sensitivity * 0.5) + h / 2;
            if (i === 0) {
                ctx.moveTo(i, y);
            } else {
                ctx.lineTo(i, y);
            }
        }
        ctx.stroke();

        // Mittellinie
        ctx.strokeStyle = '#004400';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
    }

    updateHistory(volume) {
        this.history.push(volume);
        if (this.history.length > this.maxHistory) {
            this.history.shift();
        }

        const bars = this.historyBars.children;
        for (let i = 0; i < bars.length; i++) {
            const histIdx = this.history.length - bars.length + i;
            if (histIdx >= 0 && histIdx < this.history.length) {
                const val = this.history[histIdx];
                const height = Math.max(1, (val / 100) * 30);
                bars[i].style.height = height + 'px';

                // Farbe basierend auf Wert
                if (val < this.thresholds.calm) {
                    bars[i].style.backgroundColor = '#808080';
                } else if (val < this.thresholds.normal) {
                    bars[i].style.backgroundColor = '#00ff00';
                } else if (val < this.thresholds.excited) {
                    bars[i].style.backgroundColor = '#ffff00';
                } else {
                    bars[i].style.backgroundColor = '#ff0000';
                }
            } else {
                bars[i].style.height = '1px';
                bars[i].style.backgroundColor = '#1a1a1a';
            }
        }
    }

    updateDesktopColor(volume) {
        const v = Math.min(100, volume);
        if (v < this.thresholds.calm) {
            this.desktop.style.backgroundColor = '#008080';
        } else if (v < this.thresholds.normal) {
            const t = (v - this.thresholds.calm) / (this.thresholds.normal - this.thresholds.calm);
            const r = Math.round(t * 40);
            const g = Math.round(128 - t * 30);
            const b = Math.round(128 - t * 30);
            this.desktop.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
        } else if (v < this.thresholds.excited) {
            const t = (v - this.thresholds.normal) / (this.thresholds.excited - this.thresholds.normal);
            const r = Math.round(40 + t * 100);
            const g = Math.round(98 - t * 40);
            const b = Math.round(98 - t * 60);
            this.desktop.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
        } else {
            const t = Math.min(1, (v - this.thresholds.excited) / (100 - this.thresholds.excited));
            const r = Math.round(140 + t * 80);
            const g = Math.round(58 - t * 40);
            const b = Math.round(38 - t * 30);
            this.desktop.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
        }
    }

    spawnParticles(volume) {
        if (volume < 20) return;

        const now = Date.now();
        const interval = Math.max(30, 300 - volume * 3);
        if (now - this.lastParticleTime < interval) return;
        this.lastParticleTime = now;

        const count = Math.ceil(volume / 25);
        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            const size = 4 + Math.random() * (volume / 10);
            particle.style.width = size + 'px';
            particle.style.height = size + 'px';
            particle.style.left = (Math.random() * 100) + '%';
            particle.style.bottom = '40px';

            // Farbe basierend auf Lautstärke
            if (volume < this.thresholds.normal) {
                particle.style.backgroundColor = `hsl(120, 100%, ${50 + Math.random() * 30}%)`;
            } else if (volume < this.thresholds.excited) {
                particle.style.backgroundColor = `hsl(60, 100%, ${50 + Math.random() * 30}%)`;
            } else {
                particle.style.backgroundColor = `hsl(${Math.random() * 30}, 100%, ${50 + Math.random() * 20}%)`;
            }

            this.particles.appendChild(particle);

            setTimeout(() => {
                particle.remove();
            }, 2000);
        }

        // Alte Partikel aufräumen
        while (this.particles.children.length > 60) {
            this.particles.removeChild(this.particles.firstChild);
        }
    }

    // ========================
    // Sound Trigger System
    // ========================

    updateTriggerUI() {
        const mode = this.triggerMode;
        if (mode === 'off') {
            this.triggerTypeName.textContent = 'Aus';
            this.triggerFreqInfo.textContent = 'Trigger deaktiviert';
            this.triggerIndicator.className = 'trigger-indicator';
            this.customFreqGroup.style.display = 'none';
            return;
        }

        const preset = this.triggerPresets[mode];
        if (!preset) return;

        const names = {
            clap: 'Klatschen', whistle: 'Pfeifen', bass: 'Bass',
            highpitch: 'Hoher Ton', voice: 'Stimme', custom: 'Benutzerdefiniert'
        };
        this.triggerTypeName.textContent = names[mode] || mode;
        this.triggerFreqInfo.textContent = `Erkennung: ${preset.label}`;
        this.triggerIndicator.className = 'trigger-indicator armed';
        this.triggerStatusText.textContent = 'Wartet auf Sound...';

        this.customFreqGroup.style.display = mode === 'custom' ? 'block' : 'none';
    }

    checkSoundTrigger(currentRms) {
        if (this.triggerMode === 'off' || this.triggerCooldown) return;

        const preset = this.triggerPresets[this.triggerMode];
        if (!preset) return;

        let triggered = false;

        if (preset.type === 'impulse') {
            // Klatschen: plötzlicher starker Anstieg im RMS
            const rmsJump = currentRms - this.prevRms;
            const threshold = 0.02 / (this.triggerSensitivity / 10);
            // Prüfe auch ob Breitband (Energie über viele Frequenzen verteilt)
            if (rmsJump > threshold) {
                const bandEnergy = this.getBandEnergy(preset.minFreq, preset.maxFreq);
                const totalEnergy = this.getTotalEnergy();
                const spread = totalEnergy > 0 ? bandEnergy / totalEnergy : 0;
                // Klatschen hat breite Frequenzverteilung (spread > 0.3)
                if (spread > 0.25) {
                    triggered = true;
                }
            }
        } else if (preset.type === 'tonal') {
            // Pfeifen: starke Energie in schmalem Band, wenig außerhalb
            const bandEnergy = this.getBandEnergy(preset.minFreq, preset.maxFreq);
            const totalEnergy = this.getTotalEnergy();
            const ratio = totalEnergy > 0 ? bandEnergy / totalEnergy : 0;
            const threshold = 0.4 / (this.triggerSensitivity / 10);
            // Pfeifen hat sehr konzentrierte Energie
            if (ratio > threshold && bandEnergy > (5 / (this.triggerSensitivity / 5))) {
                triggered = true;
            }
        } else {
            // Band: Energie in bestimmtem Frequenzbereich über Schwelle
            const bandEnergy = this.getBandEnergy(preset.minFreq, preset.maxFreq);
            const threshold = 15 / (this.triggerSensitivity / 5);
            if (bandEnergy > threshold) {
                triggered = true;
            }
        }

        if (triggered) {
            this.fireTrigger();
        }

        // Indikator updaten wenn bewaffnet aber nicht getriggert
        if (!this.triggerActive && this.isMeasuring) {
            this.triggerIndicator.className = 'trigger-indicator armed';
        }
    }

    getBandEnergy(minFreq, maxFreq) {
        if (!this.frequencyData || !this.audioContext) return 0;

        const nyquist = this.audioContext.sampleRate / 2;
        const binCount = this.frequencyData.length;
        const minBin = Math.floor((minFreq / nyquist) * binCount);
        const maxBin = Math.min(binCount - 1, Math.ceil((maxFreq / nyquist) * binCount));

        let sum = 0;
        let count = 0;
        for (let i = minBin; i <= maxBin; i++) {
            sum += this.frequencyData[i];
            count++;
        }
        return count > 0 ? sum / count : 0;
    }

    getTotalEnergy() {
        if (!this.frequencyData) return 0;
        let sum = 0;
        for (let i = 0; i < this.frequencyData.length; i++) {
            sum += this.frequencyData[i];
        }
        return sum / this.frequencyData.length;
    }

    fireTrigger() {
        if (this.triggerActive) return;

        this.triggerActive = true;
        this.triggerCooldown = true;

        // Visuelles Feedback
        this.triggerSection.classList.add('triggered');
        this.triggerIndicator.className = 'trigger-indicator triggered';
        this.triggerStatusText.textContent = 'SOUND ERKANNT!';

        // Explosions-Flash
        const flash = document.createElement('div');
        flash.className = 'trigger-explosion';
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 400);

        // Mega-Partikel-Burst
        for (let i = 0; i < 30; i++) {
            setTimeout(() => this.spawnParticles(100), i * 30);
        }

        // Nach Dauer zurücksetzen
        if (this.triggerTimeout) clearTimeout(this.triggerTimeout);
        this.triggerTimeout = setTimeout(() => {
            this.triggerActive = false;
            this.triggerSection.classList.remove('triggered');
            this.triggerIndicator.className = 'trigger-indicator armed';
            this.triggerStatusText.textContent = 'Wartet auf Sound...';
            this.mainWindow.classList.remove('mega-shake');

            // Kurzer Cooldown nach Trigger
            setTimeout(() => {
                this.triggerCooldown = false;
            }, 500);
        }, this.triggerDuration);
    }

    calibrate() {
        if (!this.isMeasuring) {
            this.statusText.textContent = 'Bitte starten Sie zuerst die Messung';
            return;
        }

        this.calibrationValue = this.smoothedVolume;
        this.statusText.textContent = `Kalibriert: ${this.calibrationValue.toFixed(1)}% als Grundlevel`;

        this.calibrateBtn.textContent = 'OK!';
        setTimeout(() => {
            this.calibrateBtn.textContent = 'Kalibrieren';
        }, 1500);
    }

    updateTimer() {
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        const s = String(now.getSeconds()).padStart(2, '0');
        this.timeText.textContent = `${h}:${m}:${s}`;
    }

    updateSystemTime() {
        const now = new Date();
        const h = String(now.getHours()).padStart(2, '0');
        const m = String(now.getMinutes()).padStart(2, '0');
        document.getElementById('systemTime').textContent = `${h}:${m}`;
    }

    startClock() {
        setInterval(() => this.updateSystemTime(), 30000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new Stimmungsbarometer();
});

if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    document.addEventListener('DOMContentLoaded', () => {
        alert('Ihr Browser unterstützt keine Mikrofonzugriffe. Bitte verwenden Sie Chrome, Firefox oder Edge.');
        document.getElementById('startBtn').disabled = true;
        document.getElementById('statusText').textContent = 'Browser nicht kompatibel';
    });
}
