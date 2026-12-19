# Anatomy Atlas

Explore a library of named bones, skeletal muscles and nerves as a cloud of glowing points. The cloud morphs between six views: the whole body, the nervous system, the skeleton, the muscles, a pathway tracer, and an index sorted by region. In Pathway view, select a muscle or nerve to follow an available schematic route.

![The atlas touring its views](docs/media/atlas.webp)

> Screenshots live in `docs/media/` (1280 and 375 wide, dark and light, every view).

**Educational only. This is not medical advice and not a clinical reference.**

## Run it

No build step and no dependencies. Serve the `docs/` folder with any static server:

```
python -m http.server 8080 --directory docs
```

then open http://localhost:8080. The same folder works on GitHub Pages.

- Drag to pan, wheel or pinch to zoom, hover for a tooltip, click for a card with the structure's relations.
- Search any structure by name: the camera flies to it and highlights it.
- The URL hash is shareable: `#v=pathway&p=Q123` (view, color mode, search, selected structure, hidden systems and regions).
- The app starts on the Body view and tours the views every few seconds until you touch something. `prefers-reduced-motion` turns the tour, the drift and the tweens off.

## How the data was built

`tools/fetch.py` queries the Wikidata SPARQL endpoint (CC0), politely and with an on-disk cache in `tools/cache/`:

1. Nodes are items with a Terminologia Anatomica 98 ID (P1323) in the bone (A02), muscle (A04) or peripheral nerve (A14.2) chapters that are subclasses of bone, muscle or nerve.
2. Edges are read from `innervated by` (P3189) and `innervates` (P3190), `anatomical branch of` (P3261) and `has anatomical branch` (P3262), `part of` (P361), `muscle origin` (P3490) and `muscle insertion` (P3491). Nerve branch trees are walked outward a few levels to pick up named branches that have no TA98 code.
3. Region and left-right pairing are assigned by keyword rules on the name (see `region_of` in the script).
4. The backbone Wikidata does not give as nodes is filled in by hand: 31 spinal cord segments (C1 to Co1), the brain, brainstem and cerebellum, the cervical, brachial, lumbar and sacral plexuses with their spinal roots, the 12 cranial nerves with their brainstem roots, and an inferred parent for every nerve that had none. Every one of those nodes and edges carries a `hand` flag in the data and is listed in [LIMITATIONS.md](LIMITATIONS.md).

Output is `docs/data/anatomy.json` (compact arrays). Re-run with `py -3.14 tools/fetch.py` (the Wikidata endpoint rate-limits; the script honors `Retry-After`).

## Where the points go

There are no meshes. Each structure gets a 2D anchor on an original front-view figure that is laid out in code (`docs/js/layouts.js`): bones along the skeleton routes, muscles along their region, nerves as curves that run from the cord out to the centroid of the muscles they supply. Each structure becomes a cluster of points, more for bigger or better connected structures. The Body, Skeleton and Muscles views use an anatomical pose; the Nervous and Pathway views raise the arms so the tree can be read. Positions inside a region are schematic, not anatomically measured.

## Tests

```
npm test
```

`node --test` runs the pure modules: layouts (finite, bounded, deterministic for every view), the data decoder and graph, nerve path tracing, search, the hash round trip, colors, easing, and a repo check for em dashes.

## Credits and licenses

- Structure names and relations: [Wikidata](https://www.wikidata.org), CC0.
- Code: MIT, Chase Builds.

See [LIMITATIONS.md](LIMITATIONS.md) before relying on anything here.

## Dataset size

172 bone entries (80 hand-added), 301 muscles, 400 nerves, 34 brain and cord centers, and 977 edges (132 hand-filled). About 44,000 points (30,000 on phones). The bone entries include aliases and group entries. There are 208 traceable muscles. See [LIMITATIONS.md](LIMITATIONS.md) for the coverage gaps and inferred connections.
