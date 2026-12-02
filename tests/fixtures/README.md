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

## Apollo 11 crew

`apollo11-crew.jpg` is the 1280 × 1005 NASA-distributed JPEG of the official
Apollo 11 prime crew portrait, photo S69-31739. Left to right are Neil Armstrong,
Michael Collins and Edwin “Buzz” Aldrin. Image credit NASA. NASA media are
generally uncopyrighted in the United States. NASA credits this image to itself
and lists no third-party copyright. This fixture is for research and is
excluded from the production build.

[Apollo 11 portrait and credit](https://www.nasa.gov/image-article/apollo-11-official-crew-portrait/) ·
[Photo number](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-47_NASA_Photo_Numbers.htm) ·
[Source JPEG](https://images-assets.nasa.gov/image/S69-31739/S69-31739~medium.jpg) ·
[NASA media usage](https://www.nasa.gov/nasa-brand-center/images-and-media/)

## Quest airlock

`quest-pale-suit.jpg` is NASA photograph ISS066-E-078592, used as an
opt-in research fixture for pale fabric against the light airlock panels.
Image credit NASA. [Quest airlock](https://www.nasa.gov/international-space-station/quest-airlock/)

## Situation Room photo

`situation-room.jpg` is the 1280 × 853 archival derivative of Official White
House Photo P050111PS-0210 by Pete Souza, taken May 1, 2011. It is a United
States government work in the public domain. The byte-pinned derivative has
SHA-256 `a4eaa143b5214759aaed29d91be818a190478eaf9d324122646336b1be5d9afa`.
The harness uses an unretouched 300 × 335 crop starting at (390, 45) to retain
three faces, one with eyeglasses. The fixture is excluded from the production
build.

[Official White House gallery](https://obamawhitehouse.archives.gov/photos-and-video/photogallery/may-1-2011) ·
[Original credit, public-domain record and derivative](https://commons.wikimedia.org/wiki/File:Obama_and_Biden_await_updates_on_bin_Laden.jpg)
