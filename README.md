# One Image: The Cat Who Definitely Didn't Touch the Sofa

[![make.fun badge](https://make.fun/badge/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a.svg)](https://make.fun/bounty/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a)
[![Rank](https://make.fun/badge/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a/lanche1234/makefun-lanche-10/rank.svg)](https://make.fun/bounty/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a)
[![Reward](https://make.fun/badge/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a/lanche1234/makefun-lanche-10/reward.svg)](https://make.fun/bounty/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a)

Bounty page: https://make.fun/bounty/u-zbgdsb-one-image-the-cat-who-definitely-didn-t-0fe2977a

## The Scene

An orange tabby cat sits upright on a living-room rug right beside a teal mid-century sofa, paws neatly together and tail curled politely around its feet. Its enormous glossy eyes and tiny closed-mouth smile radiate pure, unshakeable innocence — the universal feline expression of "Who, me? Never touched it."

The evidence right next to it tells a completely different story. The nearest seat cushion is ripped wide open with cream foam stuffing billowing out, the back cushion above it bears four parallel claw slashes, and the wooden armrest facing the cat is gouged with deep diagonal scratch marks and flying wood splinters. A second cushion lies toppled and torn on the rug with batting spilling across the floor, shed fur clumps and loose hair strands litter the scene, a knocked-over TV remote rests nearby, and ginger paw prints sit pressed into the dented fur of the other cushion. The punchline sits quietly on top of the cat's head: a single tuft of white sofa stuffing stuck to its ear, plus a stray foam crumb beside its tail, which the cat politely pretends not to notice. The frame contains no captions, letters, or numbers anywhere. Strong teal-versus-orange contrast and a wide plain wall and floor margin keep both the innocent cat silhouette and the burst cushion readable at thumbnail size.

## How `main.ts` Renders It

`main.ts` is a single self-contained procedural illustration program written in plain JavaScript syntax (no TypeScript type syntax to strip, no dependencies, and no network or randomness). It imports only Node built-ins: `node:fs`, `node:path`, and `node:zlib`.

1. **Vector-style drawing on a 2x supersampled canvas.** All artwork is drawn into a flat `Uint8Array` RGB pixel buffer at 2048x2048 (2x the target 1024x1024 resolution). A compact built-in software rasterizer implements scanline polygon filling for concave polygons, capsule-based thick polylines and outlines with round joins and pixel-level edge coverage, rounded rectangles, ellipses, cubic and quadratic Bezier paths, soft radial-falloff shadows, scalloped union-circle cloud puffs, and tapered claw-slit polygons.
2. **Layered art-directed staging.** The renderer paints the warm cream wall, baseboard, oak plank floor, and bordered rug first; then the teal sofa with wood trim, intact dented cushion, shredded seat cushion, gouged wooden armrest, and torn back cushion; then the toppled cushion, spilled foam, fur clumps, drifting tufts, and remote; and finally the ginger tabby with cel-shaded body, tabby markings, large highlighted eyes, pink nose, and innocent smile.
3. **Box-filter downsample and pure-stdlib PNG encoding.** A 2x2 box filter averages the supersampled buffer down to a smooth, antialiased 1024x1024 RGB image. Each scanline is prefixed with PNG filter byte `0`, compressed with `zlib.deflateSync`, and wrapped in standard `IHDR` (8-bit RGB, color type 2), `IDAT`, and `IEND` chunks with a custom CRC32 implementation.
4. **Output and determinism.** The PNG is written to `<process.env.MAKEFUN_OUTPUT_DIR ?? '/output'>/entry.png` (creating the directory recursively). Because every coordinate, color, and byte is fixed and `deflateSync` is deterministic, repeated runs produce byte-identical output well under 1 MiB.

Run with Node 22+:

```sh
node main.ts
```
