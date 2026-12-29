import sqlite3
import os

DB_PATH = os.path.join("instance", "athletiq.db")


def get_db():
    os.makedirs("instance", exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    db = get_db()

    db.execute("""
        CREATE TABLE IF NOT EXISTS athletes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            age INTEGER,
            sport TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    db.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            athlete_id INTEGER,
            sport TEXT NOT NULL,
            duration INTEGER DEFAULT 0,
            frames_analyzed INTEGER DEFAULT 0,
            average_left_elbow REAL,
            average_right_elbow REAL,
            average_left_knee REAL,
            average_right_knee REAL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (athlete_id) REFERENCES athletes(id)
        )
    """)

    db.commit()
    db.close()