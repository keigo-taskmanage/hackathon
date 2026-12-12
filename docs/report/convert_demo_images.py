"""デモの出品の写真を、バケットに上げる形（JPEG）にそろえる（08 の 3c「デモの出品」）。

- /home/keigo/hackathon-data/photos/demo/<no>/ の 01・02・heel・tag（webp・png・jpeg など）を読み、
  /home/keigo/hackathon-data/photos/upload/demo/<no>/<名前>.jpg に書く。バケットの listings/ で「フォルダをアップロード」で upload/demo を選ぶと listings/demo/<no>/ になる（元のファイルは触らない）
- 長い辺 1000 ピクセルまで、透明な部分は白、品質 85
- 4 枚そろっていない番号は、足りない名前を最後に出す

使い方: /home/keigo/hackathon-data/mlenv/bin/python -I /home/keigo/hackathon/docs/report/convert_demo_images.py
"""
import glob
import os

from PIL import Image

SRC = "/home/keigo/hackathon-data/photos/demo"
DST = "/home/keigo/hackathon-data/photos/upload/demo"
NAMES = ["01", "02", "heel", "tag"]
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".avif")

missing = {}
done = 0
for folder in sorted(glob.glob(os.path.join(SRC, "[0-9][0-9]"))):
    no = os.path.basename(folder)
    for name in NAMES:
        found = [p for p in glob.glob(os.path.join(folder, name + ".*")) if p.lower().endswith(EXTS)]
        if not found:
            missing.setdefault(no, []).append(name)
            continue
        im = Image.open(found[0])
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = Image.new("RGB", im.size, "white")
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
        im.thumbnail((1000, 1000))
        os.makedirs(os.path.join(DST, no), exist_ok=True)
        im.save(os.path.join(DST, no, name + ".jpg"), "JPEG", quality=85)
        done += 1

print(f"変換した: {done} 枚 → {DST}")
for no, names in missing.items():
    print(f"足りない: {no} … {', '.join(names)}")
