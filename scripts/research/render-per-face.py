"""Verify and render aligned face crops from the sideways per-face proof. Requires Pillow."""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

raw_dir, output_dir = map(Path, sys.argv[1:])
summary = json.loads((raw_dir / "summary.json").read_text())
assert not summary["external"]
ARM_NAMES = ("baseline", "upper-original", "lower-original")
LABELS = ("Both softened", "Upper original", "Lower original")
for case in summary["cases"]:
    budget = case["budget"]
    arms = [
        json.loads((raw_dir / f"sideways-pair-{budget}-{arm}.json").read_text())
        for arm in ARM_NAMES
    ]
    base = arms[0]
    rect = base["rect"]
    w, h = base["inputWidth"], base["inputHeight"]
    assert base["settings"]["rotation"] == 0
    boxes = []
    for face in sorted(case["detection"]["faces"], key=lambda face: face["y"]):
        boxes.append(
            (
                max(0, math.floor((face["x"] - rect["x"]) / rect["width"] * w)),
                max(0, math.floor((face["y"] - rect["y"]) / rect["height"] * h)),
                min(w, math.ceil((face["x"] + face["width"] - rect["x"]) / rect["width"] * w)),
                min(h, math.ceil((face["y"] + face["height"] - rect["y"]) / rect["height"] * h)),
            )
        )
    for arm, name, box in zip(arms[1:], ARM_NAMES[1:], boxes):
        assert all(
            arm[key] == base[key]
            for key in ("settings", "rect", "geometry", "source", "width", "height", "inputWidth", "inputHeight")
        )
        actual = arm["art"]["dotField"]
        baseline = base["art"]["dotField"]
        assert actual["importance"] == baseline["importance"]
        assert actual["backgroundQuietV1"] == baseline["backgroundQuietV1"]
        assert actual["portraitV3"]["toneArea"] == baseline["portraitV3"]["toneArea"]
        left, top, right, bottom = box
        spatial = range(w * h)
        inside = lambda i: left <= i % w < right and top <= i // w < bottom
        changes = [
            i for i in spatial
            if arm["prepared"][4 * i : 4 * i + 4] != base["prepared"][4 * i : 4 * i + 4]
        ]
        assert changes and all(inside(i) for i in changes)
        assert all(
            arm["prepared"][4 * i : 4 * i + 4] == arm["source"][4 * i : 4 * i + 4]
            for i in spatial if inside(i) and not actual["backgroundQuietV1"][i]
        )
        assert all(
            inside(i)
            or actual["portraitV3"]["evidence"][i] == baseline["portraitV3"]["evidence"][i]
            for i in spatial
        )
        print(f"{budget} {name}: {len(changes)} changed prepared pixels, all inside {box}")

    def page_marks(arm):
        scale = 3
        image = Image.new("RGB", (w * scale, h * scale), "white")
        draw = ImageDraw.Draw(image)
        g = arm["geometry"]
        sx = w * scale / (arm["width"] * g["pitch"])
        sy = h * scale / (arm["height"] * g["pitch"])
        for mark in arm["marks"]:
            cx, cy = (mark["x"] - g["left"]) * sx, (mark["y"] - g["top"]) * sy
            rx, ry = mark["diameter"] * sx / 2, mark["diameter"] * sy / 2
            draw.ellipse(
                (cx - rx, cy - ry, cx + rx, cy + ry),
                fill=arm["art"]["palette"][mark["color"]]["hex"],
            )
        return image

    source = Image.frombytes("RGBA", (w, h), bytes(base["source"])).convert("RGB")
    stages = []
    for arm in arms:
        prepared = Image.frombytes("RGBA", (w, h), bytes(arm["prepared"])).convert("RGB")
        palette = [tuple(bytes.fromhex(ink["hex"][1:])) for ink in arm["art"]["palette"]]
        assigned = Image.new("RGB", (w, h))
        assigned.putdata([
            palette[ink] if ink >= 0 else (255, 255, 255)
            for ink in arm["art"]["dotField"]["assignments"]
        ])
        stages.append((prepared, assigned, page_marks(arm)))

    # Match the sample extents, add surrounding hair, and rotate for upright review.
    sample_width, sample_height = 92, 84
    scale = 2
    panel_w, panel_h = sample_height * scale, sample_width * scale
    gap, left_at, heading, row_step = 9, 14, 106, panel_h + 41
    proof = Image.new(
        "RGB", (2 * left_at + 10 * panel_w + 9 * gap, heading + 2 * row_step),
        "#f0f1ef",
    )
    draw = ImageDraw.Draw(proof)
    dark = "#23312a"
    draw.text(
        (left_at, 12), f"Per-face treatment · {budget}-color budget",
        fill=dark, font=ImageFont.load_default(23),
    )
    draw.text(
        (left_at, 42), "Matching close-ups rotated upright for review",
        fill=dark, font=ImageFont.load_default(14),
    )

    def label(column, y, text, size):
        draw.text(
            (left_at + column * (panel_w + gap), y), text,
            fill=dark, font=ImageFont.load_default(size),
        )

    label(0, 67, "Accepted source", 15)
    for i, arm_label in enumerate(LABELS):
        column = 1 + 3 * i
        label(column, 67, arm_label, 15)
        for j, panel_label in enumerate(("Prepared tones", "Detailed inks", "Packed dots")):
            label(column + j, 87, panel_label, 13)

    for row, (left, top, right, bottom) in enumerate(boxes):
        center_x, center_y = (left + right) // 2, (top + bottom) // 2
        crop = (
            center_x - sample_width // 2, center_y - sample_height // 2,
            center_x + sample_width // 2, center_y + sample_height // 2,
        )
        y = heading + row * row_step
        panes = [(source, 1, Image.Resampling.BILINEAR)]
        for prepared, assigned, dots in stages:
            panes.extend((
                (prepared, 1, Image.Resampling.BILINEAR),
                (assigned, 1, Image.Resampling.NEAREST),
                (dots, 3, Image.Resampling.LANCZOS),
            ))
        for column, (image, factor, sampler) in enumerate(panes):
            pane = image.crop(tuple(value * factor for value in crop))
            pane = pane.transpose(Image.Transpose.ROTATE_90).resize((panel_w, panel_h), sampler)
            proof.paste(pane, (left_at + column * (panel_w + gap), y))
        label(0, y + panel_h + 6, ("Upper as printed", "Lower as printed")[row], 14)
    proof.save(output_dir / f"per-face-{budget}-detail.png", optimize=True)
