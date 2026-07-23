from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "assets"


def trim_and_resize(path: Path, max_size: tuple[int, int]) -> None:
    image = Image.open(path).convert("RGBA")
    bounds = image.getchannel("A").getbbox()
    if not bounds:
        raise RuntimeError(f"No opaque pixels in {path}")

    left, top, right, bottom = bounds
    padding = max(6, round(max(right - left, bottom - top) * 0.025))
    crop = image.crop(
        (
            max(0, left - padding),
            max(0, top - padding),
            min(image.width, right + padding),
            min(image.height, bottom + padding),
        )
    )
    crop.thumbnail(max_size, Image.Resampling.LANCZOS)
    crop.save(path, optimize=True)


for sprite in (ASSETS / "train").glob("*.png"):
    trim_and_resize(sprite, (520, 620))

for sprite in (ASSETS / "enemies").glob("*.png"):
    trim_and_resize(sprite, (400, 400))

sheet_path = ASSETS / "trophies" / "trophy-sheet.png"
sheet = Image.open(sheet_path).convert("RGBA")
names = ("bone", "fang", "ichor", "soul")
for index, name in enumerate(names):
    left = round(sheet.width * index / len(names))
    right = round(sheet.width * (index + 1) / len(names))
    target = ASSETS / "trophies" / f"{name}.png"
    sheet.crop((left, 0, right, sheet.height)).save(target)
    trim_and_resize(target, (220, 220))

