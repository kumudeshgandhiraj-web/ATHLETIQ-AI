import math


def calculate_angle(a, b, c):
    """
    Calculate the angle ABC in degrees.
    Each point must contain x and y coordinates.
    """

    if not all(isinstance(point, dict) for point in (a, b, c)):
        return None

    try:
        ax, ay = float(a["x"]), float(a["y"])
        bx, by = float(b["x"]), float(b["y"])
        cx, cy = float(c["x"]), float(c["y"])
    except (KeyError, TypeError, ValueError):
        return None

    ba = (ax - bx, ay - by)
    bc = (cx - bx, cy - by)

    magnitude_a = math.hypot(*ba)
    magnitude_c = math.hypot(*bc)

    if magnitude_a == 0 or magnitude_c == 0:
        return None

    dot = ba[0] * bc[0] + ba[1] * bc[1]
    cosine = dot / (magnitude_a * magnitude_c)
    cosine = max(-1.0, min(1.0, cosine))

    return round(math.degrees(math.acos(cosine)), 1)


def analyze_landmarks(landmarks):
    """
    MediaPipe pose landmark indexes:
    11,12 shoulders
    13,14 elbows
    15,16 wrists
    23,24 hips
    25,26 knees
    27,28 ankles
    """

    if not isinstance(landmarks, list) or len(landmarks) < 29:
        raise ValueError("Invalid pose landmarks")

    def point(index):
        item = landmarks[index]
        return {"x": item["x"], "y": item["y"]}

    return {
        "left_elbow": calculate_angle(
            point(11), point(13), point(15)
        ),
        "right_elbow": calculate_angle(
            point(12), point(14), point(16)
        ),
        "left_knee": calculate_angle(
            point(23), point(25), point(27)
        ),
        "right_knee": calculate_angle(
            point(24), point(26), point(28)
        )
    }