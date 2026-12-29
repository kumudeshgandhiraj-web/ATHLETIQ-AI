
import {
    FilesetResolver,
    PoseLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";

/* ==========================================
   ATHLETIQ AI
   MULTI-SPORT INTELLIGENCE PLATFORM
========================================== */

const API_BASE = "";

let poseLandmarker = null;
let cameraStream = null;
let animationId = null;

let frameCount = 0;
let angleHistory = [];

let lastInferenceTime = 0;
let lastVideoTimestamp = -1;
let processing = false;

let sportProfiles = [];

/* ==========================================
   HTML ELEMENTS
========================================== */

const elements = {
    serverStatus: document.getElementById("serverStatus"),

    sportSelect: document.getElementById("sportSelect"),
    sportFocus: document.getElementById("sportFocus"),

    athleteName: document.getElementById("athleteName"),
    athleteAge: document.getElementById("athleteAge"),
    addAthlete: document.getElementById("addAthlete"),
    athleteSelect: document.getElementById("athleteSelect"),

    aiStatus: document.getElementById("aiStatus"),

    camera: document.getElementById("camera"),
    overlay: document.getElementById("overlay"),
    cameraMessage: document.getElementById("cameraMessage"),

    startCamera: document.getElementById("startCamera"),
    stopCamera: document.getElementById("stopCamera"),
    cameraStatus: document.getElementById("cameraStatus"),

    frameCount: document.getElementById("frameCount"),

    leftElbow: document.getElementById("leftElbow"),
    rightElbow: document.getElementById("rightElbow"),
    leftKnee: document.getElementById("leftKnee"),
    rightKnee: document.getElementById("rightKnee"),

    saveSession: document.getElementById("saveSession"),
    refreshSessions: document.getElementById("refreshSessions"),
    sessionTable: document.getElementById("sessionTable")
};

/* ==========================================
   CHECK REQUIRED HTML ELEMENTS
========================================== */

function checkElements() {
    const missing = Object.entries(elements)
        .filter(([name, element]) => !element)
        .map(([name]) => name);

    if (missing.length > 0) {
        console.error("Missing HTML elements:", missing);
        throw new Error(
            "Some HTML elements are missing: " + missing.join(", ")
        );
    }
}

/* ==========================================
   API HELPER
========================================== */

async function api(path, options = {}) {
    const response = await fetch(API_BASE + path, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error(
            "Server returned an invalid response: " + response.status
        );
    }

    if (!response.ok) {
        throw new Error(
            data.error || "Server error: " + response.status
        );
    }

    return data;
}

/* ==========================================
   SPORT FALLBACK DATA
========================================== */

const DEFAULT_SPORTS = [
    {
        name: "Cricket",
        focus: ["Batting", "Bowling", "Fielding", "Movement"]
    },
    {
        name: "Football",
        focus: ["Running", "Kicking", "Balance", "Movement"]
    },
    {
        name: "Basketball",
        focus: ["Shooting", "Jumping", "Dribbling", "Movement"]
    },
    {
        name: "Badminton",
        focus: ["Footwork", "Racket movement", "Balance"]
    },
    {
        name: "Tennis",
        focus: ["Serving", "Footwork", "Racket movement"]
    },
    {
        name: "Volleyball",
        focus: ["Jumping", "Serving", "Blocking"]
    },
    {
        name: "Athletics",
        focus: ["Running", "Jumping", "Coordination"]
    },
    {
        name: "Hockey",
        focus: ["Running", "Stick movement", "Coordination"]
    },
    {
        name: "Kabaddi",
        focus: ["Agility", "Balance", "Movement"]
    },
    {
        name: "Table Tennis",
        focus: ["Footwork", "Arm movement", "Coordination"]
    },
    {
        name: "Boxing",
        focus: ["Footwork", "Arm movement", "Balance"]
    },
    {
        name: "Wrestling",
        focus: ["Balance", "Coordination", "Movement"]
    },
    {
        name: "Gymnastics",
        focus: ["Balance", "Flexibility", "Coordination"]
    },
    {
        name: "Swimming",
        focus: ["Arm movement", "Body alignment"]
    },
    {
        name: "Cycling",
        focus: ["Leg movement", "Body posture"]
    }
];

/* ==========================================
   LOAD SPORTS
========================================== */

async function loadSports() {
    elements.sportSelect.innerHTML =
        "<option value=''>Loading sports...</option>";

    try {
        const data = await api("/api/sports");

        let rawSports = data.sports || data;

        let sports = [];

        if (Array.isArray(rawSports)) {
            sports = rawSports.map(item => {
                if (typeof item === "string") {
                    return {
                        name: item,
                        focus: []
                    };
                }

                return {
                    name: item.name || item.id,
                    focus:
                        item.focus ||
                        item.movement_focus ||
                        []
                };
            });
        } else if (
            rawSports &&
            typeof rawSports === "object"
        ) {
            sports = Object.entries(rawSports).map(
                ([name, details]) => ({
                    name,
                    focus: Array.isArray(details)
                        ? details
                        : (
                            details?.focus ||
                            details?.movement_focus ||
                            []
                        )
                })
            );
        }

        sports = sports.filter(
            item => item.name && String(item.name).trim()
        );

        if (sports.length === 0) {
            throw new Error("The server returned no sports.");
        }

        sportProfiles = sports;

        console.log("Sports received from server:", sports);

    } catch (error) {
        console.warn(
            "Could not load sports from backend. Using built-in profiles.",
            error
        );

        sportProfiles = DEFAULT_SPORTS;
    }

    elements.sportSelect.innerHTML = "";

    sportProfiles.forEach(sport => {
        const option = document.createElement("option");

        option.value = sport.name;
        option.textContent = sport.name;

        elements.sportSelect.appendChild(option);
    });

    elements.sportSelect.value = "Cricket";

    updateSportFocus();

    console.log("ATHLETIQ sports ready:", sportProfiles.length);
}

/* ==========================================
   UPDATE SPORT FOCUS
========================================== */

function updateSportFocus() {
    const selected = elements.sportSelect.value;

    const sport = sportProfiles.find(
        item => item.name === selected
    );

    if (!sport) {
        elements.sportFocus.textContent =
            "Select a sport to view its movement focus.";

        return;
    }

    const focus = sport.focus || [];

    elements.sportFocus.textContent =
        Array.isArray(focus)
            ? focus.join(" • ")
            : String(focus);
}

/* ==========================================
   LOAD ATHLETES
========================================== */

async function loadAthletes() {
    try {
        const data = await api("/api/athletes");

        const athletes = data.athletes || data;

        elements.athleteSelect.innerHTML = "";

        if (!Array.isArray(athletes)) {
            throw new Error("Invalid athlete response.");
        }

        athletes.forEach(athlete => {
            const option = document.createElement("option");

            option.value = athlete.id;
            option.textContent = athlete.name;

            elements.athleteSelect.appendChild(option);
        });

    } catch (error) {
        console.error("Athlete loading error:", error);
    }
}

/* ==========================================
   ADD ATHLETE
========================================== */

async function addAthlete() {
    const name = elements.athleteName.value.trim();
    const age = Number(elements.athleteAge.value);

    if (!name) {
        alert("Enter the athlete's name.");
        return;
    }

    if (!Number.isInteger(age) || age < 1 || age > 100) {
        alert("Enter a valid age.");
        return;
    }

    try {
        await api("/api/athletes", {
            method: "POST",
            body: JSON.stringify({
                name: name,
                age: age
            })
        });

        elements.athleteName.value = "";
        elements.athleteAge.value = "";

        await loadAthletes();

        alert("Athlete added successfully.");

    } catch (error) {
        alert("Athlete error: " + error.message);
    }
}

/* ==========================================
   ANGLE CALCULATION
========================================== */

function calculateAngle(a, b, c) {
    if (!a || !b || !c) return null;

    const radians =
        Math.atan2(c.y - b.y, c.x - b.x) -
        Math.atan2(a.y - b.y, a.x - b.x);

    let degrees = Math.abs(radians * 180 / Math.PI);

    if (degrees > 180) {
        degrees = 360 - degrees;
    }

    return Math.round(degrees);
}

/* ==========================================
   LANDMARK VISIBILITY
========================================== */

function visiblePoint(point) {
    return Boolean(
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y) &&
        (
            point.visibility === undefined ||
            point.visibility > 0.35
        )
    );
}

/* ==========================================
   GET JOINT ANGLES
========================================== */

function getAngles(points) {
    function safeAngle(a, b, c) {
        if (
            !visiblePoint(points[a]) ||
            !visiblePoint(points[b]) ||
            !visiblePoint(points[c])
        ) {
            return null;
        }

        return calculateAngle(
            points[a],
            points[b],
            points[c]
        );
    }

    return {
        leftElbow: safeAngle(11, 13, 15),
        rightElbow: safeAngle(12, 14, 16),

        leftKnee: safeAngle(23, 25, 27),
        rightKnee: safeAngle(24, 26, 28)
    };
}

/* ==========================================
   SHOW JOINT ANGLES
========================================== */

function showAngles(angles) {
    elements.leftElbow.textContent =
        angles.leftElbow === null
            ? "--"
            : angles.leftElbow + "°";

    elements.rightElbow.textContent =
        angles.rightElbow === null
            ? "--"
            : angles.rightElbow + "°";

    elements.leftKnee.textContent =
        angles.leftKnee === null
            ? "--"
            : angles.leftKnee + "°";

    elements.rightKnee.textContent =
        angles.rightKnee === null
            ? "--"
            : angles.rightKnee + "°";
}

/* ==========================================
   DRAW POSE SKELETON
========================================== */

function drawPose(points) {
    const canvas = elements.overlay;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    const connections = [
        [11, 12],
        [11, 13],
        [13, 15],
        [12, 14],
        [14, 16],
        [11, 23],
        [12, 24],
        [23, 24],
        [23, 25],
        [25, 27],
        [24, 26],
        [26, 28],
        [27, 29],
        [29, 31],
        [28, 30],
        [30, 32]
    ];

    ctx.strokeStyle = "#00e5ff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 4;

    connections.forEach(([aIndex, bIndex]) => {
        const a = points[aIndex];
        const b = points[bIndex];

        if (!visiblePoint(a) || !visiblePoint(b)) {
            return;
        }

        ctx.beginPath();

        ctx.moveTo(
            a.x * canvas.width,
            a.y * canvas.height
        );

        ctx.lineTo(
            b.x * canvas.width,
            b.y * canvas.height
        );

        ctx.stroke();
    });

    points.forEach(point => {
        if (!visiblePoint(point)) return;

        ctx.beginPath();

        ctx.arc(
            point.x * canvas.width,
            point.y * canvas.height,
            5,
            0,
            Math.PI * 2
        );

        ctx.fill();
    });
}

/* ==========================================
   CLEAR POSE DISPLAY
========================================== */

function clearPose() {
    const ctx = elements.overlay.getContext("2d");

    ctx.clearRect(
        0,
        0,
        elements.overlay.width,
        elements.overlay.height
    );

    showAngles({
        leftElbow: null,
        rightElbow: null,
        leftKnee: null,
        rightKnee: null
    });
}

/* ==========================================
   PROCESS CAMERA FRAMES
========================================== */

function processFrame(timestamp) {
    if (!cameraStream) return;

    animationId = requestAnimationFrame(processFrame);

    if (
        !poseLandmarker ||
        processing ||
        elements.camera.readyState < 2
    ) {
        return;
    }

    if (timestamp - lastInferenceTime < 100) {
        return;
    }

    lastInferenceTime = timestamp;

    const video = elements.camera;

    if (video.currentTime === lastVideoTimestamp) {
        return;
    }

    lastVideoTimestamp = video.currentTime;

    processing = true;

    try {
        const result = poseLandmarker.detectForVideo(
            video,
            timestamp
        );

        const canvas = elements.overlay;

        if (
            canvas.width !== video.videoWidth ||
            canvas.height !== video.videoHeight
        ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
        }

        if (
            result.landmarks &&
            result.landmarks.length > 0
        ) {
            const points = result.landmarks[0];

            drawPose(points);

            frameCount++;

            elements.frameCount.textContent = frameCount;

            const angles = getAngles(points);

            showAngles(angles);

            angleHistory.push({
                leftElbow: angles.leftElbow,
                rightElbow: angles.rightElbow,
                leftKnee: angles.leftKnee,
                rightKnee: angles.rightKnee
            });

            if (angleHistory.length > 600) {
                angleHistory.shift();
            }

            const available = Object.values(angles)
                .filter(value => value !== null).length;

            elements.cameraStatus.textContent =
                `POSE DETECTED | ${available}/4 MEASUREMENTS AVAILABLE`;

            elements.cameraMessage.textContent =
                "Live pose analysis is running.";

            elements.saveSession.disabled = false;

        } else {
            clearPose();

            elements.cameraStatus.textContent =
                "Searching for athlete...";

            elements.cameraMessage.textContent =
                "Keep your body visible in the camera.";
        }

    } catch (error) {
        console.error("Pose analysis error:", error);

        elements.cameraStatus.textContent =
            "Analysis error: " + error.message;

    } finally {
        processing = false;
    }
}

/* ==========================================
   START CAMERA
========================================== */

async function startCamera() {
    try {
        if (!poseLandmarker) {
            alert(
                "AI model is not ready. Wait for AI MODEL READY."
            );

            return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error(
                "Camera access is unavailable. Open the app on localhost or HTTPS."
            );
        }

        if (cameraStream) {
            stopCamera();
        }

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });

        elements.camera.srcObject = cameraStream;

        await new Promise((resolve, reject) => {
            if (elements.camera.readyState >= 1) {
                resolve();
                return;
            }

            elements.camera.onloadedmetadata = resolve;
            elements.camera.onerror = reject;
        });

        await elements.camera.play();

        frameCount = 0;
        angleHistory = [];

        lastInferenceTime = 0;
        lastVideoTimestamp = -1;

        elements.frameCount.textContent = "0";

        clearPose();

        elements.saveSession.disabled = true;

        elements.cameraStatus.textContent =
            "Camera connected. AI starting...";

        elements.cameraMessage.textContent =
            "Searching for an athlete.";

        animationId = requestAnimationFrame(processFrame);

    } catch (error) {
        console.error("Camera error:", error);

        elements.cameraStatus.textContent =
            "Camera error: " + error.message;

        alert(
            "Camera could not start.\n\n" +
            error.message +
            "\n\nCheck your browser camera permission."
        );
    }
}

/* ==========================================
   STOP CAMERA
========================================== */

function stopCamera() {
    if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => {
            track.stop();
        });

        cameraStream = null;
    }

    elements.camera.srcObject = null;

    clearPose();

    elements.cameraStatus.textContent =
        "Camera stopped.";

    elements.cameraMessage.textContent =
        "Press Start Camera to begin.";
}

/* ==========================================
   AVERAGE ANGLE
========================================== */

function average(key) {
    const values = angleHistory
        .map(item => item[key])
        .filter(value => Number.isFinite(value));

    if (values.length === 0) {
        return null;
    }

    return Math.round(
        values.reduce((sum, value) => sum + value, 0) /
        values.length
    );
}

/* ==========================================
   SAVE SESSION
========================================== */

async function saveSession() {
    if (angleHistory.length === 0) {
        alert("No pose measurements available.");
        return;
    }

    const athleteId = elements.athleteSelect.value;

    if (!athleteId) {
        alert("Please add or select an athlete.");
        return;
    }

    const session = {
        athlete_id: Number(athleteId),
        sport: elements.sportSelect.value,
        frames_analyzed: frameCount,

        left_elbow: average("leftElbow"),
        right_elbow: average("rightElbow"),

        left_knee: average("leftKnee"),
        right_knee: average("rightKnee")
    };

    try {
        await api("/api/sessions", {
            method: "POST",
            body: JSON.stringify(session)
        });

        alert("Session saved successfully.");

        await loadSessions();

    } catch (error) {
        alert("Session save error: " + error.message);
    }
}

/* ==========================================
   LOAD SESSION HISTORY
========================================== */

async function loadSessions() {
    try {
        const data = await api("/api/sessions");

        const sessions = data.sessions || data;

        elements.sessionTable.innerHTML = "";

        if (!Array.isArray(sessions) || sessions.length === 0) {
            elements.sessionTable.innerHTML =
                "<tr><td colspan='6'>No sessions recorded yet.</td></tr>";

            return;
        }

        sessions.forEach(session => {
            const row = document.createElement("tr");

            const values = [
                session.athlete_name || session.athlete_id || "-",
                session.sport || "-",
                session.frames_analyzed ?? "-",
                session.left_elbow ?? "-",
                session.left_knee ?? "-",
                session.created_at || "-"
            ];

            values.forEach(value => {
                const cell = document.createElement("td");

                cell.textContent = String(value);

                row.appendChild(cell);
            });

            elements.sessionTable.appendChild(row);
        });

    } catch (error) {
        console.error("Session history error:", error);
    }
}

/* ==========================================
   CHECK SERVER
========================================== */

async function checkServer() {
    try {
        await api("/api/status");

        elements.serverStatus.textContent =
            "SERVER ONLINE";

    } catch (error) {
        elements.serverStatus.textContent =
            "SERVER OFFLINE";

        console.error("Server error:", error);
    }
}

/* ==========================================
   SERVICE WORKER
========================================== */

async function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
        try {
            await navigator.serviceWorker.register(
                "/static/sw.js"
            );

            console.log("Service worker registered.");

        } catch (error) {
            console.warn(
                "Service worker registration failed:",
                error
            );
        }
    }
}

/* ==========================================
   INITIALIZE APPLICATION
========================================== */

async function initialize() {
    console.log("================================");
    console.log("ATHLETIQ AI INITIALIZING");
    console.log("================================");

    checkElements();

    elements.aiStatus.textContent =
        "INITIALIZING AI...";

    elements.startCamera.addEventListener(
        "click",
        startCamera
    );

    elements.stopCamera.addEventListener(
        "click",
        stopCamera
    );

    elements.addAthlete.addEventListener(
        "click",
        addAthlete
    );

    elements.saveSession.addEventListener(
        "click",
        saveSession
    );

    elements.refreshSessions.addEventListener(
        "click",
        loadSessions
    );

    elements.sportSelect.addEventListener(
        "change",
        updateSportFocus
    );

    elements.saveSession.disabled = true;

    await checkServer();

    // Load sports first so the dropdown is populated
    await loadSports();

    await loadAthletes();

    await loadSessions();

    await registerServiceWorker();

    // Load AI model
    await loadAI();

    console.log("ATHLETIQ AI READY");
}

/* ==========================================
   LOAD AI MODEL
========================================== */

async function loadAI() {
    try {
        elements.aiStatus.textContent =
            "LOADING AI MODEL...";

        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
        );

        const modelUrl =
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

        const options = {
            baseOptions: {
                modelAssetPath: modelUrl
            },
            runningMode: "VIDEO",
            numPoses: 1,
            minPoseDetectionConfidence: 0.45,
            minPosePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45
        };

        try {
            poseLandmarker = await PoseLandmarker.createFromOptions(
                vision,
                {
                    ...options,
                    baseOptions: {
                        ...options.baseOptions,
                        delegate: "GPU"
                    }
                }
            );

        } catch (gpuError) {
            console.warn(
                "GPU initialization failed. Trying CPU.",
                gpuError
            );

            poseLandmarker = await PoseLandmarker.createFromOptions(
                vision,
                {
                    ...options,
                    baseOptions: {
                        ...options.baseOptions,
                        delegate: "CPU"
                    }
                }
            );
        }

        elements.aiStatus.textContent =
            "AI MODEL READY";

        console.log("MediaPipe pose model loaded.");

    } catch (error) {
        console.error("AI model error:", error);

        elements.aiStatus.textContent =
            "AI MODEL ERROR";

        elements.cameraStatus.textContent =
            "AI failed to load. Check internet and browser console.";
    }
}

/* ==========================================
   START APPLICATION
========================================== */

initialize().catch(error => {
    console.error(
        "ATHLETIQ initialization failed:",
        error
    );

    if (elements.aiStatus) {
        elements.aiStatus.textContent =
            "APPLICATION ERROR";
    }
});
