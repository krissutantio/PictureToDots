"""Render four aligned crops from matched coffee proof fields. Requires Pillow."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

directory, budget, output = sys.argv[1:]
directory = Path(directory)
name = f"coffee-wood-{budget}"
baseline = json.loads((directory / f"{name}-correction.json").read_text())
candidate = json.loads((directory / f"{name}-arc-relocation.json").read_text())
w, h = baseline["inputWidth"], baseline["inputHeight"]
geometry = baseline["geometry"]
sx = w / (baseline["width"] * geometry["pitch"])
sy = h / (baseline["height"] * geometry["pitch"])
inks = [marker["hex"] for marker in baseline["art"]["palette"]]
colors = [tuple(bytes.fromhex(ink[1:])) for ink in inks]
source = Image.frombytes("RGBA", (w, h), bytes(baseline["source"])).convert("RGB")
assignments = Image.new("RGB", (w, h))
assignments.putdata(
    [
        colors[ink] if ink >= 0 else (255, 255, 255)
        for ink in baseline["art"]["dotField"]["assignments"]
    ]
)
crop = (145, 25, 223, 145)
scale = 4
supersampling = 3
clip_size = ((crop[2] - crop[0]) * scale, (crop[3] - crop[1]) * scale)
source = source.crop(crop).resize(clip_size, Image.Resampling.BILINEAR)
assignments = assignments.crop(crop).resize(clip_size, Image.Resampling.NEAREST)


def render_marks(marks):
    multiplier = scale * supersampling
    width, height = clip_size
    image = Image.new("RGB", (width * supersampling, height * supersampling), "white")
    draw = ImageDraw.Draw(image)
    for mark in marks:
        x = ((mark["x"] - geometry["left"]) * sx - crop[0]) * multiplier
        y = ((mark["y"] - geometry["top"]) * sy - crop[1]) * multiplier
        rx = mark["diameter"] * sx * multiplier / 2
        ry = mark["diameter"] * sy * multiplier / 2
        draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=inks[mark["color"]])
    return image.resize(clip_size, Image.Resampling.LANCZOS)


stages = (
    ("Accepted source crop", source),
    ("Detailed ink assignments", assignments),
    ("Current Simplify", render_marks(baseline["marks"])),
    ("Relocated marks", render_marks(candidate["marks"])),
)
proof = Image.new("RGB", (4 * clip_size[0] + 5 * 16, clip_size[1] + 96), "#f0f1ef")
draw = ImageDraw.Draw(proof)
draw.text(
    (16, 14),
    f"Coffee saucer edge · {budget}-color budget",
    fill="#202322",
    font=ImageFont.load_default(22),
)
for i, (label, stage) in enumerate(stages):
    x = 16 + i * (clip_size[0] + 16)
    draw.text((x, 51), label, fill="#202322", font=ImageFont.load_default(16))
    proof.paste(stage, (x, 76))
proof.save(output, optimize=True)
