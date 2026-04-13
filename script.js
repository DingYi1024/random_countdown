document.addEventListener("DOMContentLoaded", () => {
    const minInput = document.getElementById("min-duration");
    const maxInput = document.getElementById("max-duration");
    const timerDisplay = document.getElementById("timer-number");
    const labelDisplay = document.getElementById("timer-label");
    const startBtn = document.getElementById("start-btn");
    const stopBtn = document.getElementById("stop-btn");
    const resetBtn = document.getElementById("reset-btn");
    const statusText = document.getElementById("status-text");
    const statusChip = document.getElementById("status-chip");
    const progressBar = document.getElementById("progress-bar");
    const rangeSummary = document.getElementById("range-summary");
    const targetValue = document.getElementById("target-value");
    const statRange = document.getElementById("stat-range");
    const statState = document.getElementById("stat-state");
    const statProgress = document.getElementById("stat-progress");
    const presetButtons = Array.from(document.querySelectorAll(".preset-btn"));
    const canvas = document.getElementById("confetti-canvas");
    const ctx = canvas.getContext("2d");
    const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const SETTINGS_KEY = "countdown_settings_v5";
    const CIRCUMFERENCE = 597;
    const numberFormatter = new Intl.NumberFormat(navigator.languages?.[0] || "zh-CN");

    let countdownInterval;
    let timeLeft = 0;
    let totalTime = 0;
    let isRunning = false;
    let particles = [];

    const formatSeconds = (seconds) => `${numberFormatter.format(seconds)} 秒`;
    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

    const parseRange = () => {
        const min = Number.parseInt(minInput.value, 10);
        const max = Number.parseInt(maxInput.value, 10);
        const valid = Number.isInteger(min) && Number.isInteger(max) && min >= 1 && max >= min;

        return { min, max, valid };
    };

    const setTimerAccent = (color, glow) => {
        document.documentElement.style.setProperty("--timer-accent", color);
        document.documentElement.style.setProperty("--timer-glow", glow);
        progressBar.style.stroke = color;
        timerDisplay.style.color = color;
    };

    const setStatus = (state, text) => {
        statusChip.dataset.state = state;
        statusText.textContent = text;
        statState.textContent = text;
    };

    const setProgress = (ratio) => {
        const percent = Math.round(clamp(ratio, 0, 1) * 100);
        statProgress.textContent = `${percent}%`;
    };

    const updateTargetValue = (seconds) => {
        targetValue.textContent = seconds > 0 ? formatSeconds(seconds) : "-- 秒";
    };

    const updatePresetButtons = (min, max, valid) => {
        presetButtons.forEach((button) => {
            const match = valid
                && Number.parseInt(button.dataset.min, 10) === min
                && Number.parseInt(button.dataset.max, 10) === max;

            button.classList.toggle("active", match);
        });
    };

    const updateRangeSummary = () => {
        const { min, max, valid } = parseRange();

        minInput.setAttribute("aria-invalid", String(!valid));
        maxInput.setAttribute("aria-invalid", String(!valid));

        if (valid) {
            rangeSummary.textContent = `将在 ${formatSeconds(min)} 到 ${formatSeconds(max)} 之间抽取。`;
            statRange.textContent = `${numberFormatter.format(min)}-${numberFormatter.format(max)} 秒`;
        } else {
            rangeSummary.textContent = "区间无效，请让最大值不小于最小值。";
            statRange.textContent = "区间无效";
        }

        updatePresetButtons(min, max, valid);
    };

    const saveSettings = () => {
        try {
            localStorage.setItem(
                SETTINGS_KEY,
                JSON.stringify({
                    min: minInput.value,
                    max: maxInput.value
                })
            );
        } catch (error) {
            console.warn("LocalStorage save failed", error);
        }
    };

    const loadSettings = () => {
        try {
            const savedSettings = localStorage.getItem(SETTINGS_KEY);

            if (!savedSettings) {
                return;
            }

            const parsedSettings = JSON.parse(savedSettings);
            minInput.value = parsedSettings.min || 30;
            maxInput.value = parsedSettings.max || 50;
        } catch (error) {
            console.warn("LocalStorage load failed", error);
        }
    };

    let audioCtx;
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (error) {
        console.error("Audio not supported", error);
    }

    const playTone = (freq, type, duration, volume = 0.1) => {
        if (!audioCtx) {
            return;
        }

        try {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            gain.gain.setValueAtTime(volume, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + duration);

            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + duration);
        } catch (error) {
            console.warn("Tone playback failed", error);
        }
    };

    const playBeep = () => playTone(880, "sine", 0.1);

    const playChime = () => {
        playTone(523.25, "triangle", 0.5, 0.2);
        window.setTimeout(() => playTone(783.99, "triangle", 0.8, 0.2), 200);
    };

    const resizeCanvas = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    };

    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();

    class Particle {
        constructor() {
            this.x = canvas.width / 2;
            this.y = canvas.height / 2;
            this.size = Math.random() * 8 + 4;
            this.speedX = (Math.random() - 0.5) * 15;
            this.speedY = (Math.random() - 0.5) * 15 - 5;
            this.color = `hsl(${Math.random() * 360}, 70%, 60%)`;
            this.gravity = 0.2;
            this.life = 1;
        }

        update() {
            this.speedY += this.gravity;
            this.x += this.speedX;
            this.y += this.speedY;
            this.life -= 0.01;
        }

        draw() {
            ctx.fillStyle = this.color;
            ctx.globalAlpha = this.life;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const fireConfetti = () => {
        if (reduceMotionQuery.matches) {
            return;
        }

        particles = Array.from({ length: 80 }, () => new Particle());

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            for (let index = particles.length - 1; index >= 0; index -= 1) {
                const particle = particles[index];
                particle.update();
                particle.draw();

                if (particle.life <= 0) {
                    particles.splice(index, 1);
                }
            }

            ctx.globalAlpha = 1;

            if (particles.length > 0) {
                requestAnimationFrame(animate);
            }
        };

        animate();
    };

    const syncIdleView = () => {
        timerDisplay.classList.remove("pulse", "finished");
        timerDisplay.textContent = "--";
        labelDisplay.textContent = "等待开始…";
        progressBar.style.strokeDashoffset = CIRCUMFERENCE;
        updateTargetValue(0);
        setProgress(0);
        setTimerAccent("var(--accent)", "rgba(219, 92, 63, 0.2)");
    };

    const updateDisplay = (seconds) => {
        const ratio = totalTime > 0 ? seconds / totalTime : 0;
        const hue = Math.round(12 + ratio * 160);
        const color = `hsl(${hue}, 72%, 42%)`;

        timerDisplay.textContent = numberFormatter.format(seconds);
        progressBar.style.strokeDashoffset = CIRCUMFERENCE - (ratio * CIRCUMFERENCE);
        setTimerAccent(color, "rgba(15, 139, 141, 0.18)");
        setProgress(1 - ratio);

        if (seconds <= 5 && seconds > 0) {
            timerDisplay.classList.add("pulse");
            labelDisplay.textContent = `准备结束，剩余 ${formatSeconds(seconds)}。`;

            if (seconds <= 3) {
                playBeep();
            }

            return;
        }

        timerDisplay.classList.remove("pulse", "finished");
        labelDisplay.textContent = `剩余 ${formatSeconds(seconds)}。`;
    };

    const setInputsDisabled = (disabled) => {
        minInput.disabled = disabled;
        maxInput.disabled = disabled;
        presetButtons.forEach((button) => {
            button.disabled = disabled;
        });
    };

    const startCountdown = () => {
        if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume();
        }

        const { min, max, valid } = parseRange();

        if (!valid) {
            updateRangeSummary();
            window.alert("请输入有效的随机区间。");
            return;
        }

        clearInterval(countdownInterval);

        timeLeft = Math.floor(Math.random() * (max - min + 1)) + min;
        totalTime = timeLeft;
        isRunning = true;

        saveSettings();
        setInputsDisabled(true);
        startBtn.disabled = true;
        stopBtn.disabled = false;
        resetBtn.disabled = false;

        updateTargetValue(totalTime);
        setStatus("running", "运行中");
        updateDisplay(timeLeft);

        countdownInterval = window.setInterval(() => {
            timeLeft -= 1;

            if (timeLeft <= 0) {
                clearInterval(countdownInterval);
                finishCountdown();
                return;
            }

            updateDisplay(timeLeft);
        }, 1000);
    };

    const stopCountdown = () => {
        clearInterval(countdownInterval);
        isRunning = false;

        timerDisplay.classList.remove("pulse");
        labelDisplay.textContent = "当前轮次已停止，再次开始会重新抽取。";
        setStatus("stopped", "已停止");

        setInputsDisabled(false);
        startBtn.disabled = false;
        stopBtn.disabled = true;
        resetBtn.disabled = false;
    };

    const finishCountdown = () => {
        clearInterval(countdownInterval);
        isRunning = false;
        timeLeft = 0;

        timerDisplay.textContent = "0";
        timerDisplay.classList.remove("pulse");
        timerDisplay.classList.add("finished");
        labelDisplay.textContent = "时间到，流程完成。";
        progressBar.style.strokeDashoffset = CIRCUMFERENCE;
        setTimerAccent("var(--success)", "rgba(42, 138, 91, 0.18)");
        setProgress(1);
        setStatus("finished", "已完成");

        setInputsDisabled(false);
        startBtn.disabled = false;
        stopBtn.disabled = true;
        resetBtn.disabled = false;

        playChime();
        fireConfetti();
    };

    const resetCountdown = () => {
        clearInterval(countdownInterval);
        isRunning = false;
        timeLeft = 0;
        totalTime = 0;

        setInputsDisabled(false);
        startBtn.disabled = false;
        stopBtn.disabled = true;
        resetBtn.disabled = true;
        setStatus("idle", "待命");
        updateRangeSummary();
        syncIdleView();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const applyPreset = (event) => {
        if (isRunning) {
            return;
        }

        minInput.value = event.currentTarget.dataset.min;
        maxInput.value = event.currentTarget.dataset.max;

        updateRangeSummary();
        saveSettings();
    };

    [minInput, maxInput].forEach((input) => {
        input.addEventListener("input", () => {
            updateRangeSummary();
            saveSettings();
        });
    });

    presetButtons.forEach((button) => {
        button.addEventListener("click", applyPreset);
    });

    startBtn.addEventListener("click", startCountdown);
    stopBtn.addEventListener("click", stopCountdown);
    resetBtn.addEventListener("click", resetCountdown);

    loadSettings();
    updateRangeSummary();
    setStatus("idle", "待命");
    syncIdleView();
});
