"""モデルの画像を、アップロード用の JPEG にそろえる（08 の 3c・6-19）

使い方（Keigo が実行する）:
    /home/keigo/hackathon-data/mlenv/bin/python -I /home/keigo/hackathon/docs/report/convert_model_images.py

- /home/keigo/hackathon-data/photos/models/ の webp・avif・png・jpg を読み、
  同じ名前の .jpg（長い辺 1000 ピクセルまで、透明な所は白、品質 85）に書き直す
- 元のファイル（.jpg 以外）は photos/models/_orig/ に移す。.jpg は上書きする
- 読めないもの（.jxl など）は何もしないで名前を出す → 別の形式で保存し直す
"""
import glob
import os
import shutil

from PIL import Image

DIR = "/home/keigo/hackathon-data/photos/models"
ORIG = os.path.join(DIR, "_orig")
MAX_SIDE = 1000

os.makedirs(ORIG, exist_ok=True)
done, failed = [], []
for path in sorted(glob.glob(os.path.join(DIR, "*"))):
    if os.path.isdir(path) or path.endswith(":Zone.Identifier"):
        continue
    stem, ext = os.path.splitext(os.path.basename(path))
    try:
        im = Image.open(path)
        im.load()
    except Exception:
        failed.append(os.path.basename(path))
        continue
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert("RGB")
    im.thumbnail((MAX_SIDE, MAX_SIDE))
    if ext.lower() != ".jpg":
        shutil.move(path, os.path.join(ORIG, os.path.basename(path)))
    im.save(os.path.join(DIR, stem + ".jpg"), "JPEG", quality=85)
    done.append(f"{stem}.jpg {im.size[0]}x{im.size[1]}")

print("JPEG にした:", len(done))
for d in done:
    print("  ", d)
if failed:
    print("読めなかった（jpg・png・webp で保存し直す）:", ", ".join(failed))
