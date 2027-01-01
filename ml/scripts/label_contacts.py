"""Makes a local page for marking the true contact frame of every stroke.

Run from ml/, after `export_dataset.py --videos` on the same folder:
  .venv/bin/python scripts/label_contacts.py --videos path/to/folder

Open output/contact_labels/index.html, click the frame where the ball touches
the strings, then "Download CSV". The page works offline and remembers the
choices in the browser. It holds images of the players: do not share it.
"""

from __future__ import annotations

import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ML_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_DIR))

from api.main import MODEL_PATH
from pose_pipeline.video_io import SUPPORTED_EXTENSIONS, VideoReader
from scripts.export_dataset import file_id
from stroke_analysis.contact_labels import HALF_WINDOW_MS, MAX_SHIFT_MS, crop_box, window_frames
from stroke_analysis.dataset import read_rows

IMAGE_PX = 420
MARGIN_MS = HALF_WINDOW_MS + MAX_SHIFT_MS + 50.0


def _body_points(landmarker, image_bgr: np.ndarray) -> np.ndarray | None:
    import mediapipe as mp

    height, width = image_bgr.shape[:2]
    rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
    poses = landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)).pose_landmarks
    if not poses:
        return None
    points = [(p.x * width, p.y * height) for p in poses[0] if p.visibility >= 0.5]
    return np.array(points) if len(points) >= 8 else None


def make_images(path: Path, video_id: str, rows: list[dict[str, str]], output: Path) -> list[dict]:
    from mediapipe.tasks.python import BaseOptions, vision

    contacts = {int(row["stroke_number"]): float(row["contact_ms"]) for row in rows}
    times: list[float] = []
    kept: dict[int, np.ndarray] = {}  # compressed, only frames near a stroke
    with VideoReader(path) as reader:
        width, height = reader.info.width, reader.info.height
        for frame in reader.frames():
            times.append(frame.timestamp_ms)
            if any(abs(frame.timestamp_ms - contact) <= MARGIN_MS for contact in contacts.values()):
                kept[frame.index] = cv2.imencode(".jpg", frame.image_bgr, [cv2.IMWRITE_JPEG_QUALITY, 95])[1]

    strokes = []
    options = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(MODEL_PATH)))
    with vision.PoseLandmarker.create_from_options(options) as landmarker:
        for number, contact in contacts.items():
            frames = window_frames(np.array(times), contact, f"{video_id}-{number}")
            # A few frames together: the body moves, and one may have no pose.
            found = [_body_points(landmarker, cv2.imdecode(kept[f], cv2.IMREAD_COLOR))
                     for f in frames[:: max(1, len(frames) // 4)]]
            if all(points is None for points in found):  # a small player is missed more often
                found = [_body_points(landmarker, cv2.imdecode(kept[f], cv2.IMREAD_COLOR)) for f in frames]
            found = [points for points in found if points is not None]
            x0, y0, x1, y1 = crop_box(np.concatenate(found), width, height) if found else (0, 0, width, height)
            shown = []
            for index in frames:
                name = f"{video_id}_{number}_{index}.jpg"
                crop = cv2.imdecode(kept[index], cv2.IMREAD_COLOR)[y0:y1, x0:x1]
                scale = IMAGE_PX / crop.shape[0]
                cv2.imwrite(str(output / "frames" / name),
                            cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA
                                       if scale < 1 else cv2.INTER_CUBIC), [cv2.IMWRITE_JPEG_QUALITY, 88])
                shown.append({"frame": index, "ms": round(times[index], 1), "image": name})
            strokes.append({"video_id": video_id, "source": path.name, "stroke": number, "frames": shown})
    return strokes


PAGE = """<!doctype html><html lang="ro"><meta charset="utf-8"><title>Contact real</title>
<style>
body{font:16px system-ui;background:#0d0f10;color:#f4f5f6;margin:0 auto;padding:20px;max-width:1500px}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin:16px 0}
.frame{padding:0;border:4px solid #272b2f;border-radius:10px;overflow:hidden;background:#16191b;color:inherit;cursor:pointer}
.frame img{width:100%;display:block}.frame.on,.choice.on{border-color:#b4e352}
.bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;position:sticky;top:0;background:#0d0f10;padding:10px 0}
.bar button{font:inherit;padding:10px 16px;border-radius:10px;border:2px solid #33383d;background:#1e2124;color:inherit;cursor:pointer}
.bar button.on{border-color:#b4e352}p{color:#a9afb6;margin:6px 0}
</style>
<h1>Marchează contactul real</h1>
<p>Dă click pe cadrul în care mingea atinge corzile. Dacă e între două cadre, alege-l pe cel mai apropiat.</p>
<div class="bar"><button id="prev">← Înapoi</button><button id="next">Înainte →</button>
<button id="no_ball" class="choice">Nu e minge / nu e lovitură</button>
<button id="unclear" class="choice">Nu se vede clar</button>
<button id="outside" class="choice">Contactul nu e în aceste cadre</button>
<strong id="title"></strong><button id="save">Descarcă CSV</button></div>
<div id="grid"></div>
<script>
const S=__DATA__,KEY='contact-labels-v1',L=JSON.parse(localStorage.getItem(KEY)||'{}');
const id=s=>s.video_id+'/'+s.stroke+'/'+s.frames.map(f=>f.frame).join('-'),$=x=>document.getElementById(x);
let i=Math.max(0,S.findIndex(s=>!L[id(s)]));
function set(label,f){L[id(S[i])]={label,frame:f?f.frame:'',ms:f?f.ms:''};localStorage.setItem(KEY,JSON.stringify(L));draw()}
function draw(){const s=S[i],l=L[id(s)]||{};
 $('title').textContent=`Lovitura ${i+1} din ${S.length} · ${S.filter(x=>L[id(x)]).length} marcate`;
 for(const c of ['no_ball','unclear','outside'])$(c).classList.toggle('on',l.label===c);
 $('grid').replaceChildren(...s.frames.map(f=>{const b=document.createElement('button');
  b.className='frame'+(l.label==='contact'&&l.frame===f.frame?' on':'');
  const m=document.createElement('img');m.src='frames/'+f.image;m.alt='Cadrul '+f.frame;
  b.append(m,'Cadrul '+f.frame);b.onclick=()=>set('contact',f);return b}))}
function go(d){i=Math.min(S.length-1,Math.max(0,i+d));draw();scrollTo(0,0)}
for(const c of ['no_ball','unclear','outside'])$(c).onclick=()=>set(c);
$('prev').onclick=()=>go(-1);$('next').onclick=()=>go(1);
onkeydown=e=>{if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)};
$('save').onclick=()=>{const rows=[['video_id','source','stroke_number','label','frame','contact_ms']];
 for(const s of S){const l=L[id(s)];if(l)rows.push([s.video_id,s.source,s.stroke,l.label,l.frame,l.ms])}
 const q=v=>'"'+String(v).replaceAll('"','""')+'"',a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(q).join(',')).join('\\n')+'\\n'],{type:'text/csv'}));
 a.download='contact_labels.csv';a.click()};
draw();
</script></html>"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Make a page for marking true contact frames.")
    parser.add_argument("--videos", type=Path, required=True, metavar="FOLDER")
    parser.add_argument("--dataset", type=Path, default=ML_DIR / "output" / "dataset_videos.csv")
    parser.add_argument("--output", type=Path, default=ML_DIR / "output" / "contact_labels")
    args = parser.parse_args(argv)
    if not args.dataset.is_file():
        parser.error(f"{args.dataset} is missing: run export_dataset.py --videos first")
    if not args.videos.is_dir():
        parser.error(f"not a folder: {args.videos}")

    by_video: dict[str, list[dict[str, str]]] = {}
    for row in read_rows(args.dataset):
        by_video.setdefault(row["video_id"], []).append(row)
    paths = {file_id(p): p for p in sorted(args.videos.iterdir())
             if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS}
    (args.output / "frames").mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max_workers=3) as pool:
        jobs = [pool.submit(make_images, path, video_id, by_video[video_id], args.output)
                for video_id, path in paths.items() if video_id in by_video]
        strokes = [stroke for job in jobs for stroke in job.result()]
    if not strokes:
        print("No strokes of these videos are in the dataset file.", file=sys.stderr)
        return 1
    # "<" is escaped so a file name can never close the script element.
    data = json.dumps(strokes).replace("<", "\\u003c")
    (args.output / "index.html").write_text(PAGE.replace("__DATA__", data), encoding="utf-8")
    print(f"{len(strokes)} strokes ready: {args.output / 'index.html'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
