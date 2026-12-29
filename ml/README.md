# ml/: Pose estimation prototype

Local pipeline (OpenCV + MediaPipe Pose Landmarker, VIDEO mode): reads an MP4/MOV,
detects 33 body landmarks per frame, writes an annotated video and a landmark CSV.
Separate from the mobile app; no cloud, no training.

## Setup (Python 3.12)
```bash
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
mkdir -p models && curl -fL -o models/pose_landmarker_full.task \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task
```

## Run
```bash
.venv/bin/python -m pose_pipeline path/to/forehand.mov --output-dir output
.venv/bin/python -m unittest discover tests
```
Outputs: `output/<name>_pose.mp4`, `output/<name>_landmarks.csv`
(one row per landmark; frames without a detection have `pose_detected=0`).

## Swing analysis (from the landmark CSV)
```bash
.venv/bin/python -m stroke_analysis output/<name>_landmarks.csv --pose-video output/<name>_pose.mp4
```
Detects swings from right-wrist speed peaks (`--left-handed` for the left wrist) and writes
`output/<name>_swings.csv` (one row per swing: phase timings, peak wrist speed estimated by
the model, elbow/knee angles, shoulder–hip separation) and `output/<name>_swings.mp4`.
Impact is approximated as peak wrist speed; the ball is not tracked.

## Local analysis API (used by the mobile app)
```bash
.venv/bin/uvicorn api.main:app --host 0.0.0.0 --port 8000
```
`POST /analyses` (multipart: `video`, `stroke_type`, optional `dominant_hand`) returns the swings and metrics as JSON;
`GET /health` checks the model. The upload is processed in a temporary folder and deleted.
No authentication: run it only on a trusted local network. The app finds it on the same
computer as the Expo dev server (override with `EXPO_PUBLIC_API_URL`).

## Dataset export (for manual labelling)
```bash
.venv/bin/python scripts/export_dataset.py --videos path/to/folder   # add --left-handed if needed
.venv/bin/python scripts/export_dataset.py --sessions
```
Writes one row per detected stroke to `output/dataset_videos.csv` / `output/dataset_sessions.csv`
(not committed). Fill in `coach_label` with `good`, `needs_work` or `not_a_stroke`; exporting
again keeps the labels, matched by `video_id` and contact time. Missing values are empty cells.
Use one of the two files for training, not both: the same clip has a different `video_id` in each.
Split training and test data by `video_id`, never by row. `confidence_score` describes how clearly
the stroke was recorded (heuristic, see `stroke_analysis/confidence.py`), not how good it was.

## Blackboard architecture (`blackboard/`)
`Controller` runs knowledge sources (`PoseEstimator` → `StrokeDetector` →
`BiomechanicsAnalyzer` → `FeedbackGenerator`) as soon as their inputs are on the
shared `Blackboard`. Two input modes: `analyze_video(path, config)` and
`analyze_pose_frames(series, config)` (precomputed landmarks; the interface a
future on-device client would use, not implemented yet). The API uses `analyze_video`.

Video regression test against the pre-blackboard pipeline (needs a real video):
```bash
PTC_REGRESSION_VIDEO=path/to/video.mp4 .venv/bin/python -m unittest tests.test_regression
```
