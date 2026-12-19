"""Build docs/data/anatomy.json from Wikidata (CC0).

Properties used (checked against the live endpoint):
  P1323 Terminologia Anatomica 98 ID, P3189 innervated by, P3190 innervates,
  P3261 anatomical branch of, P3262 has anatomical branch, P361 part of,
  P3490 muscle origin, P3491 muscle insertion, P4882 segmental innervation.
Usage: py -3.14 tools/fetch.py
"""
import json, os, re, sys, time
from wd import query, v, qid

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "docs", "data", "anatomy.json")

KINDS = ["bone", "muscle", "nerve", "center"]
REGIONS = ["Head", "Neck", "Thorax", "Abdomen", "Pelvis", "Shoulder", "Arm", "Forearm", "Hand", "Thigh", "Leg", "Foot", "Brain", "Spinal cord"]
ETYPES = ["innervated_by", "branch_of", "part_of", "origin", "insertion", "root_of", "segment"]
CLASSES = {"bone": "Q265868", "muscle": "Q7365", "nerve": "Q9620"}
TA_PREFIX = {"bone": "A02.", "muscle": "A04.", "nerve": "A14.2"}

RULES = [  # (region, regex) checked in order against the lowercase name
    ("Neck", r"\b(colli|scalen\w*|musculus scalenus|nuchae|suboccipital|sternothyroid|thyroid|supraclavicular|cervical)\b"),
    ("Hand", r"\b(hand|hands|finger|fingers|thumb|metacarp\w*|carpal|carpus|pollicis brevis|opponens|lumbrical\w* (of|muscles of) (the )?hand|palmar|scaphoid|lunate|triquetr\w*|pisiform|trapezium|trapezoid bone|capitate|hamate|hamulus|digiti minimi manus|phalanx of (the )?hand|phalanges of (the )?hand|of hand|manus)\b"),
    ("Foot", r"\b(foot|feet|toe|toes|metatars\w*|tarsal|tarsus|calcaneus|calcaneal|talus|navicular|cuboid|cuneiform|hallucis|plantar|pedis|phalanx of (the )?foot|phalanges of (the )?foot)\b"),
    ("Leg", r"\b(tibia|tibial|fibula|fibular|peroneus|peroneal|leg|crural|gastrocnemius|soleus|popliteus|plantaris|digitorum longus|digitorum brevis|sural|saphenous|malleol\w*)\b"),
    ("Thigh", r"\b(femur|femoral|thigh|femoris|quadriceps|sartorius|gracilis|adductor (longus|brevis|magnus|minimus)|pectineus|tensor fasciae latae|vastus|patella|patellar|semitendinosus|semimembranosus|sciatic)\b"),
    ("Forearm", r"\b(palmaris|digiti minimi muscle|extensor digiti|radius|radial|ulna|ulnar|forearm|carpi|supinator|pronator|digitorum|brachioradialis|pollicis longus|interosseous)\b"),
    ("Arm", r"\b(articularis cubiti|humerus|humeral|biceps brachii|triceps brachii|brachialis|coracobrachialis|brachii|arm|anconeus|musculocutaneous|axillary)\b"),
    ("Shoulder", r"\b(upper trunk|middle trunk|inferior trunk|brachial|divisions? of brachial|subclavian|supraclavicular|scapula\w*|clavic\w*|deltoid|supraspinatus|infraspinatus|teres|subscapularis|trapezius|rhomboid\w*|serratus anterior|pectoralis|latissimus|levator scapulae|acromi\w*|glenoid|shoulder|suprascapular|thoracodorsal|subclavius)\b"),
    ("Pelvis", r"\b(pubo\w*|iliococcygeus|pelvi\w*|ilium|iliac|ischi\w*|pubi\w*|sacrum|sacral|coccy\w*|gluteus|gluteal|piriformis|obturator|iliacus|psoas|levator ani|perine\w*|hip bone|acetabul\w*|pudendal|gemellus|quadratus femoris|sphincter)\b"),
    ("Abdomen", r"\b(lumborum|lumbar|abdomin\w*|rectus abdominis|oblique|transvers\w* abdominis|quadratus lumborum|inguinal|linea alba|pyramidalis|cremaster|ilioinguinal|iliohypogastric|genitofemoral|subcostal)\b"),
    ("Thorax", r"\b(esophageal|pulmonary|costarum|subcostalis|sternalis|erector|iliocostalis|multifidus|rotatores|interspinales|intertransversarii|transversospinales|vagal|cardiac|back|sympathetic|rib|ribs|costal|sternum|sternal|thorac\w*|intercostal\w*|diaphragm\w*|serratus posterior|manubri\w*|xiphoid|transversus thoracis|phrenic|vagus)\b"),
    ("Neck", r"\b(cervical|neck|hyoid|sternocleidomastoid|scalene\w*|platysma|longus colli|longus capitis|digastric|mylohyoid|stylohyoid|geniohyoid|omohyoid|sternohyoid|thyrohyoid|infrahyoid|suprahyoid|laryn\w*|pharyn\w*|atlas|axis|trachea\w*|splenius|semispinalis|spinalis|longissimus|accessory|hypoglossal|ansa)\b"),
    ("Head", r"\b(epicranius|occipitofrontalis|temporoparietalis|chin|mastication|palate|palatal|auditory|extraocular|cochlear|ciliary|petrosal|tympan\w*|alveolar|dental|labial|masseteric|parotid|infraorbital|supraorbital|supratrochlear|infratrochlear|ampullary|utricular|saccular|nasopalatine|pterygopalatine|meningeal|intermediate nerve|chorda|scarpa|nasociliary|sternocleido\w*|vestibular|caroticotympanic|carotid sinus|skull|cranial|cranium|frontal|parietal|temporal|occipital|sphenoid\w*|ethmoid\w*|mandib\w*|maxill\w*|zygomat\w*|nasal|lacrimal|palatin\w*|vomer|concha|orbicul\w*|masseter|temporalis|pterygoid|buccinator|auricul\w*|ocul\w*|rectus (superior|inferior|medial|lateral|capitis)|obliquus|levator palpebrae|nasalis|risorius|mentalis|frontalis|occipitalis|procerus|corrugator|depressor|levator labii|levator anguli|stapedius|tensor tympani|tongue|glossus|ear|malleus|incus|stapes|facial|trigeminal|optic|olfactory|trochlear|abducens|vestibulo\w*|glossopharyngeal|ophthalmic|lingual|buccal|mental|orbit\w*|palpebr\w*|face|head|scalp|eye\w*)\b"),
]
RULES = [(r, re.compile(p)) for r, p in RULES]
MIDLINE = re.compile(r"\b(vertebra\w*|sacrum|coccyx|sternum|sternal|manubrium|xiphoid|hyoid|frontal bone|occipital bone|sphenoid bone|ethmoid bone|vomer|mandible|linea alba|atlas|axis|diaphragm|spinal)\b")


GENERIC = {
    "muscle": re.compile(r"muscular system|muscle belly|fusiform|flat muscle|straight muscle|triangular|quadrate muscle|two-|three-|four-|pennate|striated|tendinous intersection|fascia|back muscles|^muscles? of |^muscle of|^(adductor|flexor|extensor|dilator|levator) muscle$|^rotator$|extraocular muscle$|epicranius muscle$"),
    "nerve": re.compile(r"fibers?\b|^autonomic nerves|^sensory nerve|^mixed nerve|^spinal nerve$|root of|ramus|trunk of spinal|rami communicans|vascular nerves|ganglion|cranial nervi|meningeal branches|\broots?\b"),
}


def region_of(name, kind, ta, fallback=True):
    n = name.lower()
    for reg, rx in RULES:
        if rx.search(n):
            return reg
    if "vertebra" in n:
        return "Thorax"
    if not fallback:
        return None
    t = ta or ""
    if kind == "bone":
        return "Head" if t.startswith("A02.1") else "Thorax" if t.startswith(("A02.2", "A02.3")) else "Arm" if t.startswith("A02.4") else "Thigh"
    if kind == "muscle":
        return "Head" if t.startswith("A04.1") else "Neck" if t.startswith("A04.2") else "Thorax" if t.startswith("A04.3") else "Arm" if t.startswith("A04.4") else "Thigh"
    return "Thorax"


BONE_RX = re.compile(r"^(?!.*\b(of|zone|tubercle|line|surface|process|segment|subdivision|part|space|set)\b).*\bbone$|^(vertebra|rib|skull|bone organ type|bone|ossicle|auditory ossicle|vertebral column)$")
MUSCLE_RX = re.compile(r"muscle")
NERVE_RX = re.compile(r"nerve|plexus")
# Wikidata only has these as aggregate classes, parts or numbered-series classes; the individual bones are hand-filled below.
BONE_DROP = re.compile(r"^[ctl]\d+ vertebra|^os centrale|base of skull|neurocranium|calvaria|^orbit$|fossa|arch|malleolus|tuberosity|promontory|epicondyle|^ala of|process|bone of hand|bones of|tarsal bones|^carpal bone$|metacarpal bones|metatarsal bones|"
                       r"^(long|flat|short|irregular|sesamoid|pneumatized|wormian) bone$|suprasternal|true rib|false rib|vertebral column|human skull|vertebra|vertebrae|^rib$|^second rib|phalanx|^atlas$|^axis$|premaxilla|auditory ossicle|lateral part of")


def kind_of(labels):
    """Kind from the labels of the item's direct superclasses / types (no heavy property paths)."""
    low = [x.lower() for x in labels]
    if any(NERVE_RX.search(x) for x in low):
        return "nerve"
    if any(MUSCLE_RX.search(x) for x in low):
        return "muscle"
    if any(BONE_RX.search(x) for x in low):
        return "bone"
    return None


def inherit_nerve_regions(rows, erows):
    """Nerves whose name says nothing about a region take the majority region of the muscles they supply, else their parent's."""
    from collections import Counter
    strict = {}
    for i, r in enumerate(rows):
        if r[2] == 2:
            reg = region_of(r[1], "nerve", r[6], fallback=False)
            if reg:
                r[3] = REGIONS.index(reg)
                strict[i] = True
    sup = {}
    for a, b, t, _ in erows:
        if t == ETYPES.index("innervated_by") and rows[a][2] == 1:
            sup.setdefault(b, []).append(rows[a][3])
    for i, r in enumerate(rows):
        if r[2] == 2 and i not in strict and sup.get(i):
            r[3] = Counter(sup[i]).most_common(1)[0][0]
            strict[i] = True
    par = {}
    for a, b, t, _ in erows:
        if t in (ETYPES.index("branch_of"), ETYPES.index("part_of")) and rows[a][2] == 2 and rows[b][2] == 2:
            par.setdefault(a, b)
    for _ in range(6):
        for i, r in enumerate(rows):
            if r[2] == 2 and i not in strict and i in par and par[i] in strict:
                r[3] = rows[par[i]][3]
                strict[i] = True


def fetch_set(kind):
    pre = TA_PREFIX[kind]
    q = ('SELECT ?x ?l ?t ?cl WHERE { ?x wdt:P1323 ?t. FILTER(STRSTARTS(?t, "%s")) ?x rdfs:label ?l. FILTER(lang(?l) = "en") '
         'OPTIONAL { ?x wdt:P279|wdt:P31 ?c. ?c rdfs:label ?cl. FILTER(lang(?cl) = "en") } }' % pre)
    items = {}
    for b in query(q, "nodes " + kind):
        x = qid(v(b, "x"))
        e = items.setdefault(x, {"name": v(b, "l"), "ta": v(b, "t"), "cl": []})
        e["ta"] = min(e["ta"], v(b, "t"))
        if v(b, "cl"):
            e["cl"].append(v(b, "cl"))
    out = {x: e for x, e in items.items() if kind_of(e["cl"]) == kind}
    if kind == "muscle":  # muscles whose superclass is a more specific muscle-group label
        for x, e in items.items():
            n = e["name"].lower()
            if x not in out and re.search(r"muscles?", n) and not re.search(r"bursa|sheath|fascia|tendon|ligament|compartment|nerve|artery|vein", n) and kind_of(e["cl"]) is None:
                out[x] = e
    if kind == "bone":
        out = {x: e for x, e in out.items() if not BONE_DROP.search(e["name"].lower())}
        for e in out.values():
            e["name"] = re.sub(r"^human ", "", e["name"])
    return out


def classify(ids):
    """kind + label for arbitrary QIDs, from direct superclass labels."""
    items = {}
    ids = sorted(ids)
    for i in range(0, len(ids), 400):
        vals = " ".join("wd:" + x for x in ids[i:i + 400])
        q = ("SELECT ?x ?l ?t ?cl WHERE { VALUES ?x { %s } ?x rdfs:label ?l. FILTER(lang(?l) = 'en') OPTIONAL { ?x wdt:P1323 ?t } "
             "OPTIONAL { ?x wdt:P279|wdt:P31 ?c. ?c rdfs:label ?cl. FILTER(lang(?cl) = 'en') } }" % vals)
        for b in query(q, f"classify {i}"):
            x = qid(v(b, "x"))
            e = items.setdefault(x, {"name": v(b, "l"), "ta": v(b, "t") or "", "cl": []})
            if v(b, "t") and (not e["ta"] or v(b, "t") < e["ta"]):
                e["ta"] = v(b, "t")
            if v(b, "cl"):
                e["cl"].append(v(b, "cl"))
    return {x: {"name": e["name"], "kind": kind_of(e["cl"]), "ta": e["ta"]} for x, e in items.items()}


def pairs(prop, extra=""):
    q = "SELECT ?a ?b WHERE { %s ?a wdt:%s ?b. FILTER(STRSTARTS(STR(?b), 'http://www.wikidata.org/entity/Q')) }" % (extra, prop)
    return [(qid(v(r, "a")), qid(v(r, "b"))) for r in query(q, prop)]


def collect_edges():
    """Global edge lists, one cheap query per property: (child, parent, type)."""
    rows = set()
    for a, b in pairs("P3189"):
        rows.add((a, b, "innervated_by"))          # muscle a innervated by nerve b
    for a, b in pairs("P3190"):
        rows.add((b, a, "innervated_by"))          # nerve a innervates muscle b
    for a, b in pairs("P3261"):
        rows.add((a, b, "branch_of"))
    for a, b in pairs("P3262"):
        rows.add((b, a, "branch_of"))
    for a, b in pairs("P361", '?a wdt:P1323 ?t. FILTER(STRSTARTS(?t, "A14.2"))'):
        rows.add((a, b, "part_of"))
    for a, b in pairs("P3490"):
        rows.add((a, b, "origin"))
    for a, b in pairs("P3491"):
        rows.add((a, b, "insertion"))
    return rows


def main():
    nodes = {}  # qid -> dict
    for kind in ("bone", "muscle", "nerve"):
        for x, e in fetch_set(kind).items():
            nodes[x] = {"name": e["name"], "kind": kind, "ta": e["ta"]}
        print(kind, sum(1 for n in nodes.values() if n["kind"] == kind), flush=True)

    nodes = {x: n for x, n in nodes.items() if not (n["kind"] in GENERIC and GENERIC[n["kind"]].search(n["name"].lower()))}
    allrows = collect_edges()
    print("raw edges", len(allrows), flush=True)
    # grow the node set through the edge lists: an unknown endpoint joins when it classifies as the right kind
    asked = set()
    for rnd in range(2):
        touch = {t for r in allrows for t in r[:2]}
        link = {t for r in allrows if (r[0] in nodes) != (r[1] in nodes) for t in r[:2]}
        unknown = (link - set(nodes)) - asked
        if not unknown:
            break
        asked |= unknown
        info = classify(unknown)
        added = 0
        for x, e in info.items():
            if e["kind"] and x not in nodes and not (e["kind"] in GENERIC and GENERIC[e["kind"]].search(e["name"].lower())):
                nodes[x] = {"name": e["name"], "kind": e["kind"], "ta": e["ta"] or ""}
                added += 1
        print("round", rnd, "asked", len(unknown), "added", added, flush=True)

    def ok(a, b, t):
        ka, kb = nodes[a]["kind"], nodes[b]["kind"]
        if t == "innervated_by":
            return ka == "muscle" and kb == "nerve"
        if t in ("branch_of", "part_of"):
            return ka == "nerve" and kb == "nerve"
        if t in ("origin", "insertion"):
            return ka == "muscle" and kb == "bone"
        return False
    edges = {e for e in allrows if e[0] in nodes and e[1] in nodes and e[0] != e[1] and ok(*e)}
    print("valid edges", len(edges), flush=True)

    order = {k: i for i, k in enumerate(KINDS)}
    ids = sorted(nodes, key=lambda x: (order[nodes[x]["kind"]], nodes[x]["ta"] or "~", nodes[x]["name"]))
    idx = {x: i for i, x in enumerate(ids)}
    rows = []
    for x in ids:
        n = nodes[x]
        region = region_of(n["name"], n["kind"], n["ta"])
        lat = 0 if MIDLINE.search(n["name"].lower()) else 1
        rows.append([x, n["name"], KINDS.index(n["kind"]), REGIONS.index(region), lat, 0, n["ta"] or ""])
    erows = sorted([idx[a], idx[b], ETYPES.index(t), 0] for a, b, t in edges)
    inherit_nerve_regions(rows, erows)
    out = {"v": 1, "src": "Wikidata (CC0), queried " + time.strftime("%Y-%m-%d"), "kinds": KINDS, "regions": REGIONS, "etypes": ETYPES,
           "ncols": ["id", "name", "kind", "region", "bilateral", "hand", "ta98"], "nodes": rows, "edges": erows}
    add_backbone(out)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    c = {k: sum(1 for r in out["nodes"] if r[2] == i) for i, k in enumerate(KINDS)}
    print("wrote", c, "edges", len(out["edges"]), "hand nodes", sum(r[5] for r in out["nodes"]), "hand edges", sum(e[3] for e in out["edges"]))


CRANIAL = [("olfactory nerve", "Brain"), ("optic nerve", "Brain"), ("oculomotor nerve", "Brainstem"), ("trochlear nerve", "Brainstem"),
           ("trigeminal nerve", "Brainstem"), ("abducens nerve", "Brainstem"), ("facial nerve", "Brainstem"), ("vestibulocochlear nerve", "Brainstem"),
           ("glossopharyngeal nerve", "Brainstem"), ("vagus nerve", "Brainstem"), ("accessory nerve", "Brainstem"), ("hypoglossal nerve", "Brainstem")]
PLEXUS = [("cervical plexus", ["C1", "C2", "C3", "C4"], "Neck"), ("brachial plexus", ["C5", "C6", "C7", "C8", "T1"], "Shoulder"),
          ("lumbar plexus", ["L1", "L2", "L3", "L4"], "Abdomen"), ("sacral plexus", ["L4", "L5", "S1", "S2", "S3", "S4"], "Pelvis")]
ROUTE_KEYS = [  # orphan peripheral nerve -> plexus by name/region
    (r"femoral|obturator|saphenous|genitofemoral|ilioinguinal|iliohypogastric|lateral cutaneous nerve of thigh|subcostal", "lumbar plexus"),
    (r"sciatic|tibial|fibular|peroneal|gluteal|pudendal|sural|plantar|piriformis|perineal|coccygeal|posterior cutaneous nerve of thigh", "sacral plexus"),
    (r"phrenic|cervical|supraclavicular|great auricular|lesser occipital|transverse cervical|ansa", "cervical plexus"),
]
CRANIAL_KEYS = [
    (r"mandibular|maxillary|ophthalmic|trigeminal|lingual|buccal|mental|infraorbital|auriculotemporal|alveolar|frontal nerve|lacrimal|nasociliary|supraorbital|supratrochlear|zygomatic", "trigeminal nerve"),
    (r"facial|temporal branch|marginal mandibular|cervical branch of facial|chorda tympani|stapedius", "facial nerve"),
    (r"vagus|laryngeal|pharyngeal|cardiac|pulmonary", "vagus nerve"),
    (r"hypoglossal", "hypoglossal nerve"), (r"glossopharyngeal|tympanic", "glossopharyngeal nerve"),
    (r"oculomotor|ciliary", "oculomotor nerve"), (r"accessory", "accessory nerve"),
]


def add_hand_bones(out, ensure):
    """Numbered series that Wikidata only has as classes, plus the ossicles and named sesamoids."""
    for i in range(1, 8):
        ensure("Cervical vertebra C%d" % i, "bone", "Neck", 0, "vC%d" % i)
    for i in range(1, 13):
        ensure("Thoracic vertebra T%d" % i, "bone", "Thorax", 0, "vT%d" % i)
        ensure("Rib %d" % i, "bone", "Thorax", 1, "rib%d" % i)
    for i in range(1, 6):
        ensure("Lumbar vertebra L%d" % i, "bone", "Abdomen", 0, "vL%d" % i)
        ensure("Metacarpal bone %d" % i, "bone", "Hand", 1, "mc%d" % i)
        ensure("Metatarsal bone %d" % i, "bone", "Foot", 1, "mt%d" % i)
    for hand_or_foot, reg in (("finger", "Hand"), ("toe", "Foot")):
        for digit in range(1, 6):
            for seg in ("proximal", "middle", "distal"):
                if digit == 1 and seg == "middle":
                    continue
                ensure("%s phalanx of %s %d" % (seg.capitalize(), hand_or_foot, digit), "bone", reg, 1, "ph%s%d%s" % (hand_or_foot[0], digit, seg[0]))
    for nm, reg, key in (("Malleus", "Head", "mal"), ("Incus", "Head", "inc"), ("Stapes", "Head", "sta"),
                         ("Medial sesamoid bone of the great toe", "Foot", "ses1"), ("Lateral sesamoid bone of the great toe", "Foot", "ses2"),
                         ("Sesamoid bone of the thumb (medial)", "Hand", "ses3"), ("Sesamoid bone of the thumb (lateral)", "Hand", "ses4"), ("Fabella", "Thigh", "fab")):
        ensure(nm, "bone", reg, 0 if nm == "Stapes" and False else 1, key)


def add_backbone(out):
    """Hand-filled backbone: spinal segments, brain, plexuses, cranial nerves, and inferred roots. Everything added here has hand = 1."""
    nodes, edges = out["nodes"], out["edges"]
    kind_i = {k: i for i, k in enumerate(out["kinds"])}
    reg_i = {r: i for i, r in enumerate(out["regions"])}
    et = {t: i for i, t in enumerate(out["etypes"])}
    by_name = {}
    for i, r in enumerate(nodes):
        by_name.setdefault(r[1].lower(), i)

    def ensure(name, kind, region, bilateral, key):
        i = by_name.get(name.lower())
        if i is not None:
            return i
        nodes.append(["h:" + key, name, kind_i[kind], reg_i[region], bilateral, 1, ""])
        by_name[name.lower()] = len(nodes) - 1
        return len(nodes) - 1

    add_hand_bones(out, ensure)
    brain = ensure("Brain", "center", "Brain", 0, "brain")
    stem = ensure("Brainstem", "center", "Brain", 0, "stem")
    ensure("Cerebellum", "center", "Brain", 0, "cbl")
    seg = {}
    names = ["C%d" % i for i in range(1, 9)] + ["T%d" % i for i in range(1, 13)] + ["L%d" % i for i in range(1, 6)] + ["S%d" % i for i in range(1, 6)] + ["Co1"]
    for s in names:
        seg[s] = ensure("Spinal cord segment " + s, "center", "Spinal cord", 0, s)
    existing = {(e[0], e[1], e[2]) for e in edges}

    def add(a, b, t):
        if a != b and (a, b, et[t]) not in existing:
            existing.add((a, b, et[t]))
            edges.append([a, b, et[t], 1])

    cranial = {}
    for nm, root in CRANIAL:
        c = ensure(nm, "nerve", "Head", 1, nm.split()[0])
        cranial[nm] = c
        add(stem if root == "Brainstem" else brain, c, "root_of")
    pl = {}
    for nm, segs, reg in PLEXUS:
        p = ensure(nm, "nerve", reg, 1, nm.split()[0])
        pl[nm] = p
        for s in segs:
            add(seg[s], p, "root_of")
    # thoracic spinal nerves stand in for intercostal supply
    nodes_n = len(nodes)
    has_parent = set(e[0] for e in edges if out["etypes"][e[2]] in ("branch_of", "part_of", "root_of") and nodes[e[0]][2] == kind_i["nerve"])
    for i in range(nodes_n):
        r = nodes[i]
        if r[2] != kind_i["nerve"] or i in has_parent or i in pl.values() or i in cranial.values():
            continue
        name = r[1].lower()
        target = None
        for rx, p in CRANIAL_KEYS:
            if re.search(rx, name):
                target = cranial[p]; break
        if target is None:
            for rx, p in ROUTE_KEYS:
                if re.search(rx, name):
                    target = pl[p]; break
        if target is None:
            reg = out["regions"][r[3]]
            target = pl["brachial plexus"] if reg in ("Shoulder", "Arm", "Forearm", "Hand") else pl["sacral plexus"] if reg in ("Pelvis", "Thigh", "Leg", "Foot") else pl["lumbar plexus"] if reg == "Abdomen" else pl["cervical plexus"] if reg == "Neck" else cranial["vagus nerve"] if reg == "Thorax" else cranial["trigeminal nerve"]
        add(i, target, "part_of")
        edges[-1][3] = 1
    edges.sort()


if __name__ == "__main__":
    sys.exit(main())
