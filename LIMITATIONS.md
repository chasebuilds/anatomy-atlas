# Limitations

Educational only. Not medical advice, not a clinical reference.

## What is hand-filled (everything else comes from Wikidata, CC0)

`tools/fetch.py` marks these with `hand = 1` in `docs/data/anatomy.json`.

- **34 centers:** brain, brainstem, cerebellum, and the 31 spinal cord segments C1 to Co1 (8 cervical, 12 thoracic, 5 lumbar, 5 sacral, 1 coccygeal).
- **4 plexuses:** cervical (roots C1-C4), brachial (C5-T1), lumbar (L1-L4), sacral (L4-S4), added when missing, with their segment roots as `root_of` edges.
- **12 cranial nerves:** reused from Wikidata when present; brainstem or brain roots (`root_of` edges) are hand-filled.
- **80 bones:** vertebrae C1-C7, T1-T12, L1-L5, 12 ribs, metacarpals, metatarsals, finger and toe phalanges, ossicles, sesamoids, fabella.
- **Parent edges for orphan nerves:** nerves with no branch edge in Wikidata get a `part_of` edge to a plexus or cranial nerve chosen by name keywords, else by region.
- Totals in the shipped file: 122 hand nodes (80 bones, 8 nerves, 34 centers), 132 hand edges (101 `part_of`, 31 `root_of`).

## Other caveats

- **Region** is assigned by keyword rules on names, then by TA98 code, and for nerves by the region of the muscles they supply or their parent. Some are wrong.
- **Left/right and midline** use a name heuristic. Wikidata items are class-level (one "biceps brachii", not two), so paired structures are mirrored in the picture.
- **Positions are schematic.** Each structure is a cluster of points on an original front-view figure laid out in code. Not measured, not to scale.
- **Bone coverage** uses 172 entries. The entries include alternate names, anatomical groupings, and manually numbered series, so the entry total is not a count of individual bones in a complete adult skeleton.
- **Muscle coverage** includes 301 entries. 208 muscles have a recorded connection to a nerve and can be traced. The other 93 have no recorded innervation in this library.
- **Nerve coverage** includes 400 entries, including plexuses and branches. Individual fibers, ganglia and isolated roots are outside the dataset.
- **Pathways** show one selected route through the peripheral nerve graph. Every available muscle trace uses at least one hand-filled connection. Some branches are assigned by name or region. The atlas does not catalog central nervous system tracts or enumerate all contributions to each muscle.
- Query results were fetched at build time; Wikidata may have changed since.
- Not tested on real browsers beyond Chromium. Canvas2D fallback is used when WebGL2 is missing.
