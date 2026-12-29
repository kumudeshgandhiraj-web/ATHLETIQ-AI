from flask import Flask, render_template, request, jsonify
from database import get_db, initialize_database
from sport_profiles import SPORT_PROFILES
from analysis_engine import analyze_landmarks

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024

initialize_database()


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/status")
def status():
    return jsonify({
        "application": "ATHLETIQ AI",
        "version": "1.0",
        "status": "online",
        "ai_engine": "Browser-based MediaPipe Pose"
    })


@app.route("/api/sports")
def sports():
    return jsonify(SPORT_PROFILES)


@app.route("/api/athletes", methods=["GET", "POST"])
def athletes():
    db = get_db()

    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        name = str(data.get("name", "")).strip()
        sport = str(data.get("sport", "")).strip()
        age = data.get("age")

        if not name or len(name) > 80:
            db.close()
            return jsonify({"error": "Enter a valid athlete name."}), 400

        if sport not in SPORT_PROFILES:
            db.close()
            return jsonify({"error": "Select a supported sport."}), 400

        if age not in (None, ""):
            try:
                age = int(age)
                if not 5 <= age <= 100:
                    raise ValueError
            except (TypeError, ValueError):
                db.close()
                return jsonify({"error": "Enter a valid age."}), 400
        else:
            age = None

        cursor = db.execute(
            "INSERT INTO athletes (name, age, sport) VALUES (?, ?, ?)",
            (name, age, sport)
        )
        db.commit()
        athlete_id = cursor.lastrowid
        db.close()

        return jsonify({
            "id": athlete_id,
            "name": name,
            "sport": sport
        }), 201

    rows = db.execute(
        "SELECT * FROM athletes ORDER BY id DESC"
    ).fetchall()
    db.close()

    return jsonify([dict(row) for row in rows])


@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json(silent=True) or {}

    try:
        result = analyze_landmarks(data.get("landmarks"))
    except (ValueError, TypeError, KeyError):
        return jsonify({"error": "Invalid pose data."}), 400

    return jsonify(result)


@app.route("/api/sessions", methods=["GET", "POST"])
def sessions():
    db = get_db()

    if request.method == "POST":
        data = request.get_json(silent=True) or {}

        sport = str(data.get("sport", "")).strip()

        if sport not in SPORT_PROFILES:
            db.close()
            return jsonify({"error": "Invalid sport."}), 400

        try:
            duration = max(0, min(86400, int(data.get("duration", 0))))
            frames = max(0, min(10000000, int(data.get("frames_analyzed", 0))))
        except (TypeError, ValueError):
            db.close()
            return jsonify({"error": "Invalid session values."}), 400

        athlete_id = data.get("athlete_id")
        if athlete_id not in (None, ""):
            try:
                athlete_id = int(athlete_id)
                exists = db.execute(
                    "SELECT id FROM athletes WHERE id = ?", (athlete_id,)
                ).fetchone()
                if not exists:
                    raise ValueError
            except (TypeError, ValueError):
                db.close()
                return jsonify({"error": "Athlete not found."}), 400
        else:
            athlete_id = None

        values = []
        for key in (
            "average_left_elbow",
            "average_right_elbow",
            "average_left_knee",
            "average_right_knee"
        ):
            value = data.get(key)
            try:
                value = None if value is None else float(value)
                if value is not None and not 0 <= value <= 180:
                    raise ValueError
            except (TypeError, ValueError):
                db.close()
                return jsonify({"error": "Invalid angle measurement."}), 400
            values.append(value)

        cursor = db.execute("""
            INSERT INTO sessions (
                athlete_id, sport, duration, frames_analyzed,
                average_left_elbow, average_right_elbow,
                average_left_knee, average_right_knee
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            athlete_id, sport, duration, frames, *values
        ))

        db.commit()
        session_id = cursor.lastrowid
        db.close()

        return jsonify({"id": session_id, "saved": True}), 201

    rows = db.execute("""
        SELECT sessions.*, athletes.name AS athlete_name
        FROM sessions
        LEFT JOIN athletes ON athletes.id = sessions.athlete_id
        ORDER BY sessions.id DESC
        LIMIT 100
    """).fetchall()

    db.close()
    return jsonify([dict(row) for row in rows])


@app.errorhandler(413)
def too_large(_error):
    return jsonify({"error": "Request is too large."}), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)