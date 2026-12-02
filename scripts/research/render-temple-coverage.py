"""Render the saved temple coverage research fields with the actual packed dots."""

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def panel(fields, box, size, mode):
    w, h = fields["inputWidth"], fields["inputHeight"]
    tw, th = fields["width"], fields["height"]
    left, top, right, bottom = box
    if mode == "source":
        image = Image.frombytes("RGBA", (w, h), bytes(fields["source"])).convert("RGB")
        return image.crop(box).resize(size, Image.Resampling.NEAREST)

    if mode == "mask":
        added = set(fields["added"])
        image = Image.new("RGB", (tw, th))
        image.putdata([
            (180, 49, 103) if i in added else (43, 48, 46) if ink >= 0 else (255, 255, 255)
            for i, ink in enumerate(fields["art"]["assignments"])
        ])
        return image.resize((w, h), Image.Resampling.NEAREST).crop(box).resize(
            size, Image.Resampling.NEAREST
        )

    design = fields["candidate"] if mode == "candidate" else fields
    supersample = 3
    raster = Image.new("RGB", tuple(n * supersample for n in size), "white")
    draw = ImageDraw.Draw(raster)
    g = design["geometry"]
    sx, sy = raster.width / (right - left), raster.height / (bottom - top)
    for mark in design["marks"]:
        x = ((mark["x"] - g["left"]) * w / (tw * g["pitch"]) - left) * sx
        y = ((mark["y"] - g["top"]) * h / (th * g["pitch"]) - top) * sy
        rx = mark["diameter"] * w * sx / (tw * g["pitch"] * 2)
        ry = mark["diameter"] * h * sy / (th * g["pitch"] * 2)
        color = design["art"]["palette"][mark["color"]]["hex"]
        draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=color)
    return raster.resize(size, Image.Resampling.LANCZOS)


def main(directory, output):
    width, gap, top = 335, 14, 63
    panels = [
        ("Situation Room glasses · enlarged detail", "situation-room", (55, 67, 165, 111)),
        ("Astronaut without glasses · face", "astronaut-full", (88, 44, 124, 88)),
        ("Quest pale suit · fabric", "quest-pale-suit", (36, 180, 92, 244)),
    ]
    height = top + sum(
        round(width * (box[3] - box[1]) / (box[2] - box[0])) + 55
        for _, _, box in panels
    )
    image = Image.new("RGB", (width * 4 + gap * 5, height), "#eef0ed")
    draw = ImageDraw.Draw(image)
    heading, label = ImageFont.load_default(24), ImageFont.load_default(16)
    draw.text((gap, 10), "Gradient-gated lower threshold coverage", font=heading, fill="#222")
    draw.text(
        (gap, 39),
        "Matched 8 x 10 in, 60 regular columns, fixed selected inks, 2 to 2.6 mm · added cells shown in magenta",
        font=label,
        fill="#222",
    )
    for title, fixture, box in panels:
        fields = json.loads((directory / f"{fixture}.json").read_text())
        height = round(width * (box[3] - box[1]) / (box[2] - box[0]))
        draw.text((gap, top), title, font=label, fill="#222")
        top += 23
        for column, (caption, mode) in enumerate([
            ("Source", "source"),
            ("Threshold", "baseline"),
            ("Added coverage", "mask"),
            ("Lower coverage result", "candidate"),
        ]):
            left = gap + column * (width + gap)
            draw.text((left, top), caption, font=label, fill="#222")
            image.paste(panel(fields, box, (width, height), mode), (left, top + 21))
        top += height + 32
    image.crop((0, 0, image.width, top)).save(output, optimize=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
