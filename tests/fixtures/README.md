# Real-photo fixtures

Pinned source: [scikit-image v0.21.0 data directory](https://github.com/scikit-image/scikit-image/tree/v0.21.0/skimage/data).
Attribution and license descriptions are recorded in its [data loader source](https://github.com/scikit-image/scikit-image/blob/v0.21.0/skimage/data/_fetchers.py).

| File            | Attribution                                                  | License noted upstream |
| --------------- | ------------------------------------------------------------ | ---------------------- |
| `astronaut.png` | NASA photograph of Eileen Collins                            | Public domain          |
| `chelsea.png`   | Chelsea the cat, Stefan van der Walt                         | CC0                    |
| `coffee.png`    | Coffee cup, Rachel Michetti, courtesy of Pikolo Espresso Bar | CC0                    |
| `rocket.jpg`    | SpaceX, DSCOVR/Falcon 9 launch                               | Public domain          |

The coffee photo is used by the research harness. The other photos are used by
the browser tests and the research harness. The source fixtures live
outside `public/` and are excluded from the production build. The multiple-face
test duplicates a close crop of the astronaut. Eyewear research adds synthetic
frames over the same public photo. See [current coverage and limits](../../docs/TESTING.md)
and [research reproduction](../../docs/RECOGNITION_RESEARCH.md).
