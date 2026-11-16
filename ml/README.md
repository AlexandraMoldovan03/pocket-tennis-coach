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
