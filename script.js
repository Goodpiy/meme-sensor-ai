// ==========================================
// 🔥 SCUBA DANCE - AI GESTURE RECOGNITION SYSTEM
// FIXED VERSION WITH CAMERA DEBUGGING
// ==========================================

// ============ CONFIGURATION ============
const CONFIG = {
    VIDEO_WIDTH: 640,
    VIDEO_HEIGHT: 480,
    MOUTH_DISTANCE_THRESHOLD: 0.08,
    MOUTH_STABLE_TIME: 300,
    WAVE_MOTION_THRESHOLD: 0.15,
    MIN_OSCILLATIONS: 3,
    HAND_CONFIDENCE_THRESHOLD: 0.7,
    FACE_CONFIDENCE_THRESHOLD: 0.5,
    FREEZE_DURATION: 2500,
};

// ============ PARTICLE SYSTEM CONFIG ============
const PARTICLE_CONFIG = {
    MAX_PARTICLES: 500,
    BURST_SIZE: 80,
    PARTICLE_LIFETIME: 2000,
    PARTICLE_SPEED_MIN: 2,
    PARTICLE_SPEED_MAX: 8,
    PARTICLE_SIZE_MIN: 4,
    PARTICLE_SIZE_MAX: 16,
    CONTINUOUS_SPAWN_RATE: 8,
    GRAVITY: 0.25,
    DAMPING: 0.97,
    SYMBOLS: ['✨', '⭐', '💫', '🌟', '✦', '✧', '◆', '●', '◎', '◈', '⚡', '🔥', '💥', '🎆', '🎇', '✴️'],
    COLORS: ['#00ffff', '#ff00ff', '#00ff00', '#ffff00', '#ff0080', '#00ffff', '#00ff88', '#ff00ff'],
};

// ============ STATE MACHINE ============
const STATES = {
    IDLE: 'IDLE',
    LEFT_DETECTED: 'LEFT_DETECTED',
    RIGHT_DETECTED: 'RIGHT_DETECTED',
    ACTIVE: 'ACTIVE',
    TRIGGERED: 'TRIGGERED',
};

// ============ GLOBAL STATE ============
let appState = {
    currentState: STATES.IDLE,
    isRunning: false,
    isFrozen: false,
    
    leftHand: null,
    rightHand: null,
    leftHandHistory: [],
    rightHandHistory: [],
    
    leftHandOnMouth: false,
    mouthStableTime: 0,
    rightHandWaving: false,
    waveOscillationCount: 0,
    waveDirection: null,
    
    faceLandmarks: null,
    
    frameCount: 0,
    lastFpsTime: Date.now(),
    fps: 0,
    lastTriggerTime: 0,
};

// ============ PARTICLE SYSTEM ============
class Particle {
    constructor(x, y, vx, vy, color, symbol, size) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.symbol = symbol;
        this.size = size;
        this.life = PARTICLE_CONFIG.PARTICLE_LIFETIME;
        this.maxLife = PARTICLE_CONFIG.PARTICLE_LIFETIME;
        this.alpha = 1;
    }
    
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vy += PARTICLE_CONFIG.GRAVITY;
        
        this.vx *= PARTICLE_CONFIG.DAMPING;
        this.vy *= PARTICLE_CONFIG.DAMPING;
        
        this.life -= dt;
        this.alpha = Math.max(0, this.life / this.maxLife);
    }
    
    draw(ctx, canvas) {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 20;
        
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(this.alpha, 0.9)})`;
        ctx.font = `bold ${this.size * 1.2}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.symbol, this.x, this.y);
        
        ctx.restore();
    }
}

class ParticleSystem {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.particles = [];
        this.particlePool = [];
        this.lastFrameTime = Date.now();
    }
    
    emit(x, y, count = 1, color = null, symbol = null) {
        for (let i = 0; i < count; i++) {
            if (this.particles.length >= PARTICLE_CONFIG.MAX_PARTICLES) {
                if (this.particlePool.length > 0) {
                    const p = this.particlePool.pop();
                    p.life = 0;
                    const idx = this.particles.indexOf(p);
                    if (idx >= 0) this.particles.splice(idx, 1);
                }
            }
            
            const angle = Math.random() * Math.PI * 2;
            const speed = PARTICLE_CONFIG.PARTICLE_SPEED_MIN + 
                         Math.random() * (PARTICLE_CONFIG.PARTICLE_SPEED_MAX - PARTICLE_CONFIG.PARTICLE_SPEED_MIN);
            
            const particle = new Particle(
                x + (Math.random() - 0.5) * 20,
                y + (Math.random() - 0.5) * 20,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                color || PARTICLE_CONFIG.COLORS[Math.floor(Math.random() * PARTICLE_CONFIG.COLORS.length)],
                symbol || PARTICLE_CONFIG.SYMBOLS[Math.floor(Math.random() * PARTICLE_CONFIG.SYMBOLS.length)],
                PARTICLE_CONFIG.PARTICLE_SIZE_MIN + Math.random() * (PARTICLE_CONFIG.PARTICLE_SIZE_MAX - PARTICLE_CONFIG.PARTICLE_SIZE_MIN)
            );
            
            this.particles.push(particle);
        }
    }
    
    burst(x, y, count = PARTICLE_CONFIG.BURST_SIZE, color = null) {
        this.emit(x, y, count, color);
    }
    
    update() {
        const now = Date.now();
        const dt = Math.min((now - this.lastFrameTime) / 1000, 0.033);
        this.lastFrameTime = now;
        
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.update(dt * 1000);
            
            if (p.life <= 0) {
                this.particlePool.push(p);
                this.particles.splice(i, 1);
            }
        }
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        for (const p of this.particles) {
            p.draw(this.ctx, this.canvas);
        }
        
        document.getElementById('particle-counter').textContent = this.particles.length;
        document.getElementById('pool-usage').textContent = 
            Math.round((this.particles.length / PARTICLE_CONFIG.MAX_PARTICLES) * 100) + '%';
    }
    
    clear() {
        this.particles = [];
        this.particlePool = [];
    }
}

// ============ DOM ELEMENTS ============
let elements = {
    video: null,
    canvas: null,
    canvasCtx: null,
    particleCanvas: null,
    particleCanvasCtx: null,
    webcam: null,
    startBtn: null,
    stopBtn: null,
    fullscreenBtn: null,
    scubaOverlay: null,
    videoPlayer: null,
    closeVideoBtn: null,
    audio: null,
    debugPanel: null,
    statusIndicators: {},
};

let particleSystem = null;

// ============ MEDIAPIPE SOLUTIONS ============
let mediaPipeSolutions = {
    hands: null,
    faceMesh: null,
    camera: null,
};

// ============ INITIALIZATION ============
async function init() {
    console.log('🚀 Initializing SCUBA DANCE System...');
    
    try {
        // Get DOM elements
        elements.video = document.getElementById('webcam');
        elements.canvas = document.getElementById('canvas-output');
        elements.canvasCtx = elements.canvas.getContext('2d', { willReadFrequently: true });
        elements.particleCanvas = document.getElementById('particle-canvas');
        elements.particleCanvasCtx = elements.particleCanvas.getContext('2d');
        
        elements.startBtn = document.getElementById('start-btn');
        elements.stopBtn = document.getElementById('stop-btn');
        elements.fullscreenBtn = document.getElementById('fullscreen-btn');
        elements.scubaOverlay = document.getElementById('scuba-overlay');
        elements.videoPlayer = document.getElementById('video-player');
        elements.closeVideoBtn = document.getElementById('close-video');
        elements.audio = document.getElementById('scuba-audio');
        elements.debugPanel = document.getElementById('debug-panel');
        
        elements.statusIndicators = {
            leftHand: document.getElementById('left-hand-indicator'),
            rightHand: document.getElementById('right-hand-indicator'),
            mouth: document.getElementById('mouth-indicator'),
            wave: document.getElementById('wave-indicator'),
        };
        
        // Set canvas sizes
        elements.canvas.width = CONFIG.VIDEO_WIDTH;
        elements.canvas.height = CONFIG.VIDEO_HEIGHT;
        elements.particleCanvas.width = CONFIG.VIDEO_WIDTH;
        elements.particleCanvas.height = CONFIG.VIDEO_HEIGHT;
        
        // Initialize particle system
        particleSystem = new ParticleSystem(elements.particleCanvas, elements.particleCanvasCtx);
        console.log('✅ Particle system initialized');
        
        // Initialize MediaPipe
        await initializeMediaPipe();
        console.log('✅ MediaPipe initialized');
        
        // Add event listeners
        setupEventListeners();
        console.log('✅ Event listeners set up');
        
        console.log('✅ Initialization complete!');
        
    } catch (error) {
        console.error('❌ Initialization error:', error);
        alert('❌ Initialization failed: ' + error.message);
    }
}

async function initializeMediaPipe() {
    console.log('📦 Loading MediaPipe solutions...');
    
    // Wait for MediaPipe to load
    let maxRetries = 30;
    let retryCount = 0;
    
    while (retryCount < maxRetries) {
        if (window.mediapipe && window.mediapipe.Hands && window.mediapipe.FaceMesh && window.mediapipe.Camera) {
            console.log('✅ MediaPipe libraries loaded');
            break;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
        retryCount++;
    }
    
    if (retryCount >= maxRetries) {
        throw new Error('MediaPipe libraries failed to load');
    }
    
    try {
        // Initialize Hands
        console.log('🤲 Initializing Hands...');
        mediaPipeSolutions.hands = new window.mediapipe.Hands({
            locateFile: file => 
                `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });
        
        mediaPipeSolutions.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: CONFIG.HAND_CONFIDENCE_THRESHOLD,
            minTrackingConfidence: 0.5,
        });
        
        mediaPipeSolutions.hands.onResults(onHandsResults);
        console.log('✅ Hands initialized');
        
        // Initialize FaceMesh
        console.log('😊 Initializing FaceMesh...');
        mediaPipeSolutions.faceMesh = new window.mediapipe.FaceMesh({
            locateFile: file =>
                `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
        });
        
        mediaPipeSolutions.faceMesh.setOptions({
            maxNumFaces: 1,
            refineLandmarks: false,
            minDetectionConfidence: CONFIG.FACE_CONFIDENCE_THRESHOLD,
            minTrackingConfidence: 0.5,
        });
        
        mediaPipeSolutions.faceMesh.onResults(onFaceMeshResults);
        console.log('✅ FaceMesh initialized');
        
    } catch (error) {
        console.error('❌ MediaPipe initialization error:', error);
        throw error;
    }
}

function setupEventListeners() {
    elements.startBtn.addEventListener('click', startApp);
    elements.stopBtn.addEventListener('click', stopApp);
    elements.fullscreenBtn.addEventListener('click', toggleFullscreen);
    elements.closeVideoBtn.addEventListener('click', closeVideoPlayer);
    window.addEventListener('resize', updateCanvasSizes);
}

function updateCanvasSizes() {
    elements.particleCanvas.width = CONFIG.VIDEO_WIDTH;
    elements.particleCanvas.height = CONFIG.VIDEO_HEIGHT;
}

// ============ HAND RESULTS CALLBACK ============
function onHandsResults(results) {
    if (!appState.isRunning) return;
    
    appState.leftHand = null;
    appState.rightHand = null;
    
    if (results.multiHandLandmarks && results.multiHandedness) {
        results.multiHandLandmarks.forEach((landmarks, idx) => {
            const handedness = results.multiHandedness[idx].label;
            const confidence = results.multiHandedness[idx].score;
            
            const hand = {
                landmarks: landmarks,
                handedness: handedness,
                confidence: confidence,
            };
            
            if (handedness === 'Left') {
                appState.leftHand = hand;
            } else if (handedness === 'Right') {
                appState.rightHand = hand;
            }
        });
    }
    
    drawHandSkeleton(results);
}

// ============ FACE MESH RESULTS CALLBACK ============
function onFaceMeshResults(results) {
    if (!appState.isRunning) return;
    appState.faceLandmarks = results.multiFaceLandmarks?.[0] || null;
}

// ============ GESTURE DETECTION ============
function updateGestureDetection() {
    if (!appState.isRunning || appState.isFrozen) return;
    
    detectMouthCover();
    detectWaveMotion();
    updateStateMachine();
    checkTrigger();
    
    if (appState.currentState === STATES.ACTIVE && !appState.isFrozen) {
        spawnContinuousParticles();
    }
}

function detectMouthCover() {
    appState.leftHandOnMouth = false;
    
    if (!appState.leftHand || !appState.faceLandmarks) {
        appState.mouthStableTime = 0;
        return;
    }
    
    const leftIndex = appState.leftHand.landmarks[8];
    const mouthCenter = calculateMouthCenter(appState.faceLandmarks);
    
    if (!mouthCenter) return;
    
    const distance = Math.hypot(
        leftIndex.x - mouthCenter.x,
        leftIndex.y - mouthCenter.y
    );
    
    updateDebugValue('mouth-distance', distance.toFixed(3));
    
    if (distance < CONFIG.MOUTH_DISTANCE_THRESHOLD) {
        appState.mouthStableTime += 16;
        
        if (appState.mouthStableTime >= CONFIG.MOUTH_STABLE_TIME) {
            appState.leftHandOnMouth = true;
            elements.statusIndicators.mouth.classList.add('active');
            
            if (appState.currentState !== STATES.IDLE) {
                const x = leftIndex.x * CONFIG.VIDEO_WIDTH;
                const y = leftIndex.y * CONFIG.VIDEO_HEIGHT;
                particleSystem.emit(x, y, 2, '#00ff00');
            }
        }
    } else {
        appState.mouthStableTime = 0;
        elements.statusIndicators.mouth.classList.remove('active');
    }
    
    updateDebugValue('confidence', Math.round(
        (appState.mouthStableTime / CONFIG.MOUTH_STABLE_TIME) * 100
    ) + '%');
}

function detectWaveMotion() {
    appState.rightHandWaving = false;
    
    if (!appState.rightHand) {
        appState.waveOscillationCount = 0;
        appState.waveDirection = null;
        return;
    }
    
    const wristX = appState.rightHand.landmarks[0].x;
    
    appState.rightHandHistory.push(wristX);
    if (appState.rightHandHistory.length > 20) {
        appState.rightHandHistory.shift();
    }
    
    if (appState.rightHandHistory.length < 5) return;
    
    const recent = appState.rightHandHistory.slice(-5);
    const velocity = recent[recent.length - 1] - recent[0];
    
    if (Math.abs(velocity) > CONFIG.WAVE_MOTION_THRESHOLD) {
        const currentDirection = velocity > 0 ? 'right' : 'left';
        
        if (appState.waveDirection && appState.waveDirection !== currentDirection) {
            appState.waveOscillationCount++;
            
            if (appState.currentState !== STATES.IDLE) {
                const wristPos = appState.rightHand.landmarks[0];
                const x = wristPos.x * CONFIG.VIDEO_WIDTH;
                const y = wristPos.y * CONFIG.VIDEO_HEIGHT;
                
                for (let i = 0; i < 4; i++) {
                    particleSystem.emit(x, y, 1, '#ff00ff');
                }
            }
        }
        
        appState.waveDirection = currentDirection;
    }
    
    if (appState.waveOscillationCount >= CONFIG.MIN_OSCILLATIONS) {
        appState.rightHandWaving = true;
        elements.statusIndicators.wave.classList.add('active');
    }
    
    updateDebugValue('wave-count', appState.waveOscillationCount);
}

function spawnContinuousParticles() {
    for (let i = 0; i < PARTICLE_CONFIG.CONTINUOUS_SPAWN_RATE; i++) {
        let x, y;
        const centerX = CONFIG.VIDEO_WIDTH / 2;
        const centerY = CONFIG.VIDEO_HEIGHT / 2;
        
        const side = Math.floor(Math.random() * 4);
        
        switch(side) {
            case 0:
                x = Math.random() * CONFIG.VIDEO_WIDTH;
                y = -20;
                break;
            case 1:
                x = Math.random() * CONFIG.VIDEO_WIDTH;
                y = CONFIG.VIDEO_HEIGHT + 20;
                break;
            case 2:
                x = -20;
                y = Math.random() * CONFIG.VIDEO_HEIGHT;
                break;
            case 3:
                x = CONFIG.VIDEO_WIDTH + 20;
                y = Math.random() * CONFIG.VIDEO_HEIGHT;
                break;
        }
        
        particleSystem.emit(x, y, 1);
    }
}

function updateStateMachine() {
    const prevState = appState.currentState;
    
    elements.statusIndicators.leftHand.classList.toggle(
        'active',
        !!appState.leftHand
    );
    elements.statusIndicators.rightHand.classList.toggle(
        'active',
        !!appState.rightHand
    );
    
    if (!appState.leftHand && !appState.rightHand) {
        appState.currentState = STATES.IDLE;
        appState.leftHandOnMouth = false;
        appState.rightHandWaving = false;
    } else if (appState.leftHandOnMouth && !appState.rightHandWaving) {
        appState.currentState = STATES.LEFT_DETECTED;
    } else if (!appState.leftHandOnMouth && appState.rightHandWaving) {
        appState.currentState = STATES.RIGHT_DETECTED;
    } else if (appState.leftHandOnMouth && appState.rightHandWaving) {
        appState.currentState = STATES.ACTIVE;
    }
    
    if (prevState !== appState.currentState) {
        console.log(`State: ${prevState} → ${appState.currentState}`);
        updateDebugValue('state-display', appState.currentState);
    }
}

function checkTrigger() {
    const now = Date.now();
    
    if (
        appState.currentState === STATES.ACTIVE &&
        !appState.isFrozen &&
        (now - appState.lastTriggerTime) > 2000
    ) {
        triggerScubaDance();
        appState.lastTriggerTime = now;
    }
}

function calculateMouthCenter(faceLandmarks) {
    if (!faceLandmarks || faceLandmarks.length < 468) return null;
    
    const mouthIndices = [61, 91, 181, 84];
    let x = 0, y = 0;
    
    mouthIndices.forEach(idx => {
        if (faceLandmarks[idx]) {
            x += faceLandmarks[idx].x;
            y += faceLandmarks[idx].y;
        }
    });
    
    return {
        x: x / mouthIndices.length,
        y: y / mouthIndices.length,
    };
}

// ============ TRIGGER ACTION ============
function triggerScubaDance() {
    console.log('🔥🔥🔥 SCUBA DANCE TRIGGERED! 🔥🔥🔥');
    
    appState.isFrozen = true;
    
    const centerX = CONFIG.VIDEO_WIDTH / 2;
    const centerY = CONFIG.VIDEO_HEIGHT / 2;
    const offsetDist = 120;
    
    particleSystem.burst(centerX, centerY, 150, '#ff0080');
    particleSystem.burst(centerX - offsetDist, centerY - offsetDist, 80, '#00ffff');
    particleSystem.burst(centerX + offsetDist, centerY - offsetDist, 80, '#ff00ff');
    particleSystem.burst(centerX - offsetDist, centerY + offsetDist, 80, '#00ff00');
    particleSystem.burst(centerX + offsetDist, centerY + offsetDist, 80, '#ffff00');
    particleSystem.burst(centerX, centerY - offsetDist, 60, '#00ff88');
    particleSystem.burst(centerX, centerY + offsetDist, 60, '#ff0088');
    particleSystem.burst(centerX - offsetDist, centerY, 60, '#88ff00');
    particleSystem.burst(centerX + offsetDist, centerY, 60, '#00ff00');
    
    elements.scubaOverlay.classList.remove('hidden');
    
    elements.audio.currentTime = 0;
    elements.audio.play().catch(e => console.log('Audio play error:', e));
    
    showVideoPlayer();
    
    appState.waveOscillationCount = 0;
    
    setTimeout(() => {
        appState.isFrozen = false;
        elements.scubaOverlay.classList.add('hidden');
    }, CONFIG.FREEZE_DURATION);
}

// ============ DRAWING ============
function drawHandSkeleton(results) {
    elements.canvasCtx.clearRect(0, 0, elements.canvas.width, elements.canvas.height);
    
    if (!results.multiHandLandmarks) return;
    
    results.multiHandLandmarks.forEach((landmarks, idx) => {
        const handedness = results.multiHandedness[idx].label;
        const color = handedness === 'Left' ? '#00ff00' : '#ff00ff';
        
        landmarks.forEach((landmark) => {
            const x = landmark.x * elements.canvas.width;
            const y = landmark.y * elements.canvas.height;
            
            elements.canvasCtx.fillStyle = color;
            elements.canvasCtx.beginPath();
            elements.canvasCtx.arc(x, y, 5, 0, Math.PI * 2);
            elements.canvasCtx.fill();
            
            elements.canvasCtx.strokeStyle = color;
            elements.canvasCtx.lineWidth = 1;
            elements.canvasCtx.globalAlpha = 0.3;
            elements.canvasCtx.beginPath();
            elements.canvasCtx.arc(x, y, 10, 0, Math.PI * 2);
            elements.canvasCtx.stroke();
            elements.canvasCtx.globalAlpha = 1;
        });
        
        drawConnections(landmarks, color);
    });
}

function drawConnections(landmarks, color) {
    const connections = [
        [0, 1], [1, 2], [2, 3], [3, 4],
        [0, 5], [5, 6], [6, 7], [7, 8],
        [5, 9], [9, 10], [10, 11], [11, 12],
        [9, 13], [13, 14], [14, 15], [15, 16],
        [13, 17], [17, 18], [18, 19], [19, 20],
        [0, 17],
    ];
    
    elements.canvasCtx.strokeStyle = color;
    elements.canvasCtx.lineWidth = 2;
    elements.canvasCtx.globalAlpha = 0.7;
    
    connections.forEach(([start, end]) => {
        const startLm = landmarks[start];
        const endLm = landmarks[end];
        
        const x1 = startLm.x * elements.canvas.width;
        const y1 = startLm.y * elements.canvas.height;
        const x2 = endLm.x * elements.canvas.width;
        const y2 = endLm.y * elements.canvas.height;
        
        elements.canvasCtx.beginPath();
        elements.canvasCtx.moveTo(x1, y1);
        elements.canvasCtx.lineTo(x2, y2);
        elements.canvasCtx.stroke();
    });
    
    elements.canvasCtx.globalAlpha = 1;
}

// ============ MAIN LOOP ============
function mainLoop() {
    if (!appState.isRunning) {
        requestAnimationFrame(mainLoop);
        return;
    }
    
    updateGestureDetection();
    
    particleSystem.update();
    particleSystem.draw();
    
    updateFPS();
    
    requestAnimationFrame(mainLoop);
}

function updateFPS() {
    appState.frameCount++;
    const now = Date.now();
    const delta = now - appState.lastFpsTime;
    
    if (delta >= 1000) {
        appState.fps = appState.frameCount;
        appState.frameCount = 0;
        appState.lastFpsTime = now;
        
        document.getElementById('fps-counter').textContent = appState.fps;
    }
}

// ============ CONTROL FUNCTIONS ============
async function startApp() {
    console.log('🎬 Starting SCUBA DANCE app...');
    
    try {
        updateDebugValue('camera-status', 'INIT...');
        
        // Check if camera already initialized
        if (!mediaPipeSolutions.camera) {
            console.log('📷 Creating camera object...');
            mediaPipeSolutions.camera = new window.mediapipe.Camera(elements.video, {
                onFrame: async () => {
                    if (!appState.isRunning) return;
                    try {
                        await mediaPipeSolutions.hands.send({ image: elements.video });
                        await mediaPipeSolutions.faceMesh.send({ image: elements.video });
                    } catch (e) {
                        console.error('Frame processing error:', e);
                    }
                },
                width: CONFIG.VIDEO_WIDTH,
                height: CONFIG.VIDEO_HEIGHT,
            });
        }
        
        console.log('📹 Initializing camera...');
        await mediaPipeSolutions.camera.initialize();
        
        console.log('🎥 Starting camera stream...');
        mediaPipeSolutions.camera.start();
        
        appState.isRunning = true;
        elements.startBtn.classList.add('active');
        elements.stopBtn.classList.remove('active');
        
        updateDebugValue('camera-status', 'ON ✓');
        console.log('✅ Camera started');
        
        mainLoop();
        
    } catch (error) {
        console.error('❌ Error starting app:', error);
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            code: error.code
        });
        
        updateDebugValue('camera-status', 'ERROR');
        
        if (error.name === 'NotAllowedError') {
            alert('❌ CAMERA PERMISSION DENIED\n\nFix:\n1. Check browser camera permission\n2. Check OS camera permission (Settings)\n3. Reload page\n4. Try again');
        } else if (error.name === 'NotFoundError') {
            alert('❌ NO CAMERA FOUND\n\nFix: Connect a webcam to your computer');
        } else {
            alert('❌ Camera Error: ' + error.message + '\n\nTry:\n1. Reload page\n2. Close other apps using camera\n3. Restart browser');
        }
    }
}

function stopApp() {
    console.log('🛑 Stopping app...');
    appState.isRunning = false;
    
    if (mediaPipeSolutions.camera) {
        try {
            mediaPipeSolutions.camera.stop();
        } catch (e) {
            console.error('Error stopping camera:', e);
        }
    }
    
    elements.startBtn.classList.remove('active');
    elements.stopBtn.classList.add('active');
    
    appState.currentState = STATES.IDLE;
    elements.scubaOverlay.classList.add('hidden');
    closeVideoPlayer();
    particleSystem.clear();
    
    updateDebugValue('camera-status', 'OFF');
    console.log('✅ App stopped');
}

function showVideoPlayer() {
    elements.videoPlayer.classList.remove('hidden');
    const danceVideo = document.getElementById('dance-video');
    danceVideo.play().catch(e => console.log('Video play error:', e));
}

function closeVideoPlayer() {
    elements.videoPlayer.classList.add('hidden');
    document.getElementById('dance-video').pause();
}

function toggleFullscreen() {
    const container = document.querySelector('.main-container');
    if (document.fullscreenElement) {
        document.exitFullscreen();
    } else {
        container.requestFullscreen().catch(err => {
            console.error('Fullscreen error:', err);
        });
    }
}

function updateDebugValue(id, value) {
    const el = document.getElementById(id);
    if (el) {
        el.textContent = value;
    }
}

// ============ START APPLICATION ============
window.addEventListener('DOMContentLoaded', init);

console.log('%c🔥 SCUBA DANCE AI Gesture Recognition System v3.0 (FIXED) 🔥', 'color: #00ffff; font-size: 16px; font-weight: bold; text-shadow: 0 0 10px #ff00ff;');
console.log('%cWith Epic Particle Animation System ✨⭐💫', 'color: #ff00ff; font-size: 12px;');
console.log('%c📷 Camera Debugging & Error Handling Enabled', 'color: #00ff88; font-size: 11px;');