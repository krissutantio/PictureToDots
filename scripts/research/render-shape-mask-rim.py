"""Reproduce the sampled glasses diagnostic from the close-crop proof fields."""

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def read_fields(directory, arm):
    return json.loads((directory / f"situation-room-12-{arm}.json").read_text())


def main(directory, output):
    threshold, dither = (read_fields(directory, arm) for arm in ("threshold", "dither"))
    w, h = threshold["inputWidth"], threshold["inputHeight"]
    tw, th = threshold["width"], threshold["height"]
    source = Image.frombytes("RGBA", (w, h), bytes(threshold["source"]))
    assert threshold["source"] == dither["source"]
    assert threshold["rect"] == dither["rect"]
    assert (w, h) == (4 * tw, 4 * th)
    cfg = threshold["settings"]["shapeMask"]
    assert cfg["mode"] == "threshold" and cfg["local"] == 0

    def ink(pixel):
        r, g, b, alpha = pixel
        raw = (1 - min(r, g, b) / 255) * alpha / 255
        return min(1, max(0, (raw - 0.5) * cfg["contrast"] + 0.5)) if raw else 0

    ink_image = Image.new("L", (w, h))
    ink_image.putdata([
        round(255 * ink(source.getpixel((x, y))))
        for y in range(h)
        for x in range(w)
    ])

    def occupied(fields, cell):
        return fields["art"]["assignments"][cell] >= 0

    def mask(fields):
        image = Image.new("L", (tw, th))
        image.putdata([0 if occupied(fields, cell) else 255 for cell in range(tw * th)])
        return image.resize((w, h), Image.Resampling.NEAREST)

    box = (55, 67, 165, 111)
    scale = 4
    panel_w, panel_h = ((end - start) * scale for start, end in zip(box[:2], box[2:]))

    def marks(fields):
        image = Image.new("RGB", (panel_w, panel_h), "white")
        draw = ImageDraw.Draw(image)
        g = fields["geometry"]
        sx, sy = (w * scale / (tw * g["pitch"]), h * scale / (th * g["pitch"]))
        for mark in fields["marks"]:
            x = (mark["x"] - g["left"]) * sx - box[0] * scale
            y = (mark["y"] - g["top"]) * sy - box[1] * scale
            rx, ry = mark["diameter"] * sx / 2, mark["diameter"] * sy / 2
            ink_color = fields["art"]["palette"][mark["color"]]["hex"]
            draw.ellipse((x - rx, y - ry, x + rx, y + ry), fill=ink_color)
        return image

    panels = [
        ("Source samples", source),
        ("Source ink amount (brighter = more ink)", ink_image),
        ("Threshold occupancy (black = on)", mask(threshold)),
        ("Dither occupancy (black = on)", mask(dither)),
        ("Threshold final colored marks", None),
        ("Dither final colored marks", None),
    ]
    points = [
        ("A", "faint left temple", 69, 86),
        ("B", "near left temple", 76, 87),
        ("C", "bridge band", 104, 87),
        ("D", "bright upper rim", 116, 86),
        ("E", "bright upper rim", 122, 86),
        ("F", "outer rim band", 144, 94),
    ]
    measurements = []
    for letter, location, x, y in points:
        cell = (y // 4) * tw + x // 4
        coverage = sum(
            ink(source.getpixel((px, py))) >= cfg["threshold"]
            for py in range(y // 4 * 4, y // 4 * 4 + 4)
            for px in range(x // 4 * 4, x // 4 * 4 + 4)
        )
        measurements.append({
            "label": letter,
            "location": location,
            "sample": [x, y],
            "ink": round(ink(source.getpixel((x, y))), 3),
            "ink_three_rows_above_and_below": [
                round(ink(source.getpixel((x, yy))), 3) for yy in (y - 3, y + 3)
            ],
            "qualifying_pixels": coverage,
            "threshold_on": occupied(threshold, cell),
            "dither_on": occupied(dither, cell),
        })

    result = Image.new("RGB", (3 * panel_w + 64, 2 * panel_h + 290), "#eef0ed")
    draw = ImageDraw.Draw(result)
    title, normal, small = (ImageFont.load_default(n) for n in (24, 17, 15))
    draw.text((16, 12), "Where the glasses rim disappears", fill="#202624", font=title)
    draw.text(
        (16, 43),
        f"Situation Room · tight 8 x 10 crop · 60 columns · threshold {cfg['threshold']:.2f} · coverage {cfg['coverage']:.2f}",
        fill="#202624",
        font=normal,
    )
    for i, (label, image) in enumerate(panels):
        left = 16 + i % 3 * (panel_w + 16)
        top = 89 + i // 3 * (panel_h + 32)
        draw.text((left, top - 22), label, fill="#202624", font=normal)
        panel = (
            image.crop(box).resize((panel_w, panel_h), Image.Resampling.NEAREST)
            if image is not None
            else marks(threshold if i == 4 else dither)
        )
        result.paste(panel, (left, top))
        if i < 2:
            for letter, _, x, y in points:
                x = left + int((x - box[0] + 0.5) * scale)
                y = top + int((y - box[1] + 0.5) * scale)
                draw.ellipse((x - 3, y - 3, x + 3, y + 3), outline="#00ffff", width=2)
                draw.line((x, y - 4, x, y - 15), fill="#00ffff", width=1)
                draw.text((x - 5, y - 30), letter, font=small, fill="#00ffff",
                          stroke_width=1, stroke_fill="#202624")
    table_top = 2 * panel_h + 132
    headings = ("Sample", "Source (x, y)", "Ink", "Ink ±3 rows", "Qualifying pixels", "Threshold", "Dither")
    columns = (16, 275, 470, 620, 806, 1060, 1250)
    for x, heading in zip(columns, headings):
        draw.text((x, table_top), heading, fill="#202624", font=normal)
    for index, row in enumerate(measurements):
        values = [
            f"{row['label']}  {row['location']}",
            str(tuple(row["sample"])),
            f"{row['ink']:.3f}",
            " / ".join(f"{v:.3f}" for v in row["ink_three_rows_above_and_below"]),
            f"{row['qualifying_pixels']} / 16",
            "on" if row["threshold_on"] else "off",
            "on" if row["dither_on"] else "off",
        ]
        for x, value in zip(columns, values):
            draw.text((x, table_top + 25 + index * 19), value, fill="#202624", font=small)
    result.save(output, optimize=True)
    print(json.dumps(measurements, indent=2))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
