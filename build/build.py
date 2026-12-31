"""family.py -> data/ (GEDCOM + JSON) -> Found's viewer bundle, English and Hebrew.

    python3 build/build.py

Stops, and keeps the last good bundle, if the family file has a mistake or if a public
export would show a living person. SHOW_LIVING=1 (set by view.sh and publish.sh, for your own
screen and the sign-in site) then adds the living people's names back. SHOW_LIVING=0 = safe to share.
"""
import json, os, re, subprocess, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from family import *            # noqa: F403  the facts
from hebrew import HE

FOUND = Path(os.environ.get("FOUND_DIR", ROOT / "found"))
BUN = os.environ.get("BUN", str(ROOT / ".tools/node_modules/.bin/bun"))
SHOW_LIVING = os.environ.get("SHOW_LIVING") == "1"
WORK = FOUND / ".local-data"                      # Found keeps this out of git
OUT, DATA = WORK / "local-preview", ROOT / "data"
REVIEWER = "Checked by a script only"             # put a name here once a person has read the texts
GRADE = {"record": ("documented", "high"), "testimony": ("strongly_supported", "medium"), "family": ("likely", "medium"),
         "strong": ("strongly_supported", "medium"), "lead": ("candidate", "low")}
KM = {"city": 8, "county": 35, "region": 140, "country": 450}

name = lambda i: " ".join(x for x in (PEOPLE[i]["given"], PEOPLE[i]["surname"]) if x)
pids = lambda s: ["p_" + x for x in s.split()]
living = {i for i, p in PEOPLE.items() if p["living"]}


def check():
    """Say everything that is wrong in family.py at once, in words."""
    bad, cited = [], set()
    def person(i, where):
        if i not in PEOPLE: bad.append(f"{where}: there is no person {i}")
    def source(keys, where):
        for k in keys.split():
            cited.add(k)
            if k not in SOURCES: bad.append(f"{where}: there is no source {k}")
    person(START, "START")
    for i, p in PEOPLE.items():
        if not re.fullmatch(r"I\d{3,}", i): bad.append(f"{i}: ids look like I001")
        if p["grade"] not in GRADE: bad.append(f"{i}: grade must be one of {', '.join(GRADE)}")
        if not p["facts"]: bad.append(f"{i} {name(i)}: no fact, so no source. Say how you know this person exists")
        if p["living"] is False and "died" not in p: bad.append(f"{i} {name(i)}: marked dead. Add died=(\"Y\", \"\") or a date")
        if p["living"] and "died" in p: bad.append(f"{i} {name(i)}: marked alive and dead")
        for _, s in p["facts"]: source(s, i)
        for pl in (p.get("born", ("", ""))[1], p.get("died", ("", ""))[1], p.get("buried", "")):
            if pl and pl not in PLACES: bad.append(f"{i}: add {pl!r} to PLACES")
    child = {}
    for h, w, ch in FAMILIES:
        for x in filter(None, (h, w, *ch)): person(x, "FAMILIES")
        for c in ch:
            if c in child: bad.append(f"FAMILIES: {c} is a child in two families")
            child[c] = (h, w)
    for who, _, _, pl, text, s in EVENTS:
        source(s, f"EVENTS {text!r}"); [person(x, "EVENTS") for x in who.split()]
        if pl and pl not in PLACES: bad.append(f"EVENTS: add {pl!r} to PLACES")
    for row, keys, title in [(CONFLICTS, -1, "CONFLICTS"), (STORIES, -1, "STORIES"), (PICTURES, -1, "PICTURES")]:
        for r in row: source(r[keys], title)
    for r in CONFLICTS + QUESTIONS: person(r[0], "CONFLICTS / QUESTIONS")
    for who in [r[5] for r in STORIES] + [r[2] for r in PICTURES]: [person(x, "STORIES / PICTURES") for x in who.split()]
    for f, *_ in PICTURES:
        if not (ROOT / f).exists(): bad.append(f"PICTURES: no file {f}")
    for k in SOURCES.keys() - {s for p in PEOPLE.values() for _, s in p["facts"]}:
        bad.append(f"SOURCES: no person's fact cites {k}. Cite it or remove it")
    # Ids are permanent: compare with the last build.
    old = DATA / "people.json"
    if old.exists() and os.environ.get("RENAMED") != "1":
        was = json.loads(old.read_text())["people"]
        if any(q["name"] == "Noa Example" for q in was): was = []      # the invented family is meant to be replaced
        for q in was:
            if q["id"] not in PEOPLE: print(f"  note: {q['id']} {q['name']} was removed. Do not use that id again")
            elif q["name"] != name(q["id"]): bad.append(f"{q['id']} was {q['name']} and is now {name(q['id'])}. If this is only a better spelling, run again with RENAMED=1")
    if bad: sys.exit("family.py needs fixing:\n  " + "\n  ".join(dict.fromkeys(bad)))
    return child


def gedcom():
    g = ["0 HEAD", "1 SOUR FamilyArchive", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 SUBM @U1@", "0 @U1@ SUBM", "1 NAME Family"]
    for i, p in PEOPLE.items():
        g += [f"0 @{i}@ INDI", f"1 NAME {p['given']} /{p['surname']}/", f"1 SEX {p['sex']}"]
        if p.get("he"): g += [f"1 NAME {p['he']}", "2 TYPE aka"]
        if p["living"]: g.append("1 RESN privacy")
        for tag, key in (("BIRT", "born"), ("DEAT", "died")):
            if key in p:
                d, pl = p[key]
                g.append(f"1 {tag} Y" if d == "Y" else f"1 {tag}")
                if d and d != "Y": g.append("2 DATE " + d)
                if pl: g.append("2 PLAC " + pl)
        if p.get("buried"): g += ["1 BURI", "2 PLAC " + p["buried"]]
        for t, _ in p["facts"]:
            g.append("1 NOTE " + t[:180]); g += ["2 CONC " + t[n:n + 180] for n in range(180, len(t), 180)]
        g += [f"1 SOUR @S_{s}@" for s in dict.fromkeys(s for _, s in p["facts"])]
        for n, (h, w, ch) in enumerate(FAMILIES):
            if i in ch: g.append(f"1 FAMC @F{n+1}@")
            if i in (h, w): g.append(f"1 FAMS @F{n+1}@")
    for n, (h, w, ch) in enumerate(FAMILIES):
        g += [f"0 @F{n+1}@ FAM"] + ([f"1 HUSB @{h}@"] if h else []) + ([f"1 WIFE @{w}@"] if w else []) + [f"1 CHIL @{c}@" for c in ch]
    for k, (t, d, u) in SOURCES.items():
        g += [f"0 @S_{k}@ SOUR", f"1 TITL {t}", f"1 PUBL {d}"] + ([f"1 NOTE {u}"] if u else [])
    return "\n".join(g + ["0 TRLR"]) + "\n"


def summary(i, tr=lambda x: x):
    """All facts of a person, each run of facts followed by its [source title]."""
    out, last = [], None
    for t, s in PEOPLE[i]["facts"]:
        if last and last != s: out[-1] += f" [{tr(SOURCES[last][0])}]"
        out.append(tr(t)); last = s
    return " ".join(out) + f" [{tr(SOURCES[last][0])}]"


def fnv(text):  # Found's own review hash
    h = 0xcbf29ce484222325
    for b in text.encode(): h = (h ^ b) * 0x100000001b3 % 2**64
    return f"{h:016x}"


def date(raw):
    y = int(re.search(r"\d{4}", raw)[0])
    d = {"raw": raw, "qualifier": "after" if raw.startswith("AFT") else "exact", "calendar": "gregorian", "earliestYear": y, "sortYear": y}
    return d if raw.startswith("AFT") else {**d, "latestYear": y}


def cli(*a): subprocess.run([BUN, "packages/cli/src/cli.ts", *a], cwd=FOUND, check=True)


def words():
    """Every sentence a reader sees, for the list of missing Hebrew."""
    yield from (TITLE, SUBTITLE)
    for t, d, _ in SOURCES.values(): yield from (t, d)
    for p in PEOPLE.values(): yield from (t for t, _ in p["facts"])
    for e in EVENTS: yield e[4]
    for c in CONFLICTS: yield from c[1:4]
    for q in QUESTIONS: yield from q[2:4]
    for s in STORIES: yield from (s[0], s[1], s[2], s[3], s[6], s[7])
    for m in PICTURES: yield m[3]


def main():
    parents = check()
    DATA.mkdir(exist_ok=True)
    (DATA / "family-tree.ged").write_text(gedcom())
    missing = [w for w in dict.fromkeys(words()) if re.search("[A-Za-z]", w) and w not in HE]
    (DATA / "untranslated.txt").write_text("\n".join(json.dumps(w, ensure_ascii=False) for w in missing))

    WORK.mkdir(exist_ok=True); (OUT / "evidence").mkdir(parents=True, exist_ok=True)
    raw, rev, tmp, out = WORK / "raw.json", WORK / "reviewed.json", WORK / "candidate.json", OUT / "published-bundle.json"
    cli("import-gedcom", f"--input={DATA/'family-tree.ged'}", f"--out={raw}", f"--title={TITLE}")
    ar = json.loads(raw.read_text()); at = ar["generatedAt"]; ar["subtitle"] = SUBTITLE
    people, by_title, src = {p["id"]: p for p in ar["people"]}, {s["title"]: s for s in ar["sources"]}, {}
    for k, (t, d, u) in SOURCES.items():
        rec = by_title[t]; src[k] = rec["id"]
        rec.update(citation=d or t, tier="secondary"); rec.pop("personIds", None)
        if u.startswith("http"): rec["url"] = u
    sids = lambda s: [src[k] for k in s.split()]
    have = {p["canonicalName"] for p in ar["places"]}      # a place only an event uses is not in the GEDCOM
    blank = {"lat": 0, "lng": 0} | (ar["places"][0] if ar["places"] else {})
    for n, w in enumerate(sorted({e[3] for e in EVENTS if e[3]} - have)):
        ar["places"].append({**blank, "id": f"pl_ev{n}", "canonicalName": w})
    for pl in ar["places"]:
        c, lat, lng, prec = PLACES[pl["canonicalName"]]
        pl.update(country=c, lat=lat, lng=lng, precision=prec, uncertaintyRadiusKm=KM[prec])
    place = {p["canonicalName"]: p["id"] for p in ar["places"]}
    for i, d in PEOPLE.items():
        p = people["p_" + i]
        p["epistemic"], p["confidence"] = GRADE[d["grade"]]
        if d.get("occupation"): p["occupation"] = d["occupation"]
        if not d["living"]: p["privateSummary"] = summary(i)
    for n, (who, kind, when, where, text, s) in enumerate(EVENTS):
        e = {"id": f"ev_x{n}", "personIds": pids(who), "kind": kind, "privateDescription": text, "epistemic": "strongly_supported", "sourceIds": sids(s)}
        if when: e["date"] = date(when)
        if where: e["placeId"] = place[where]
        ar["events"].append(e)
    for n, (who, title, claim, res, status, s) in enumerate(CONFLICTS):
        people["p_" + who].setdefault("contradictions", []).append({"id": f"claim_{n}", "title": title, "claim": claim, "resolution": res, "status": status, "sourceIds": sids(s)})
    ar["mysteries"] = []
    for who, status, q, unlock in QUESTIONS:
        p = people["p_" + who]; p["researchStatus"] = status; p["warmWith"] = unlock
        ar["mysteries"].append({"id": "m_" + who, "personId": p["id"], "personName": p["displayName"], "prompt": q, "whatWouldUnlock": unlock, "priority": "high",
            "reviewedPrompt": {"text": q, "reviewedBy": REVIEWER, "reviewedAt": at, "contentHash": fnv(q), "state": "reviewed"}})
    ar["stories"] = [{"id": f"story_{n}", "title": t, "subtitle": sub, "era": era, "region": reg, "tag": tag, "personIds": pids(who), "placeIds": [], "summary": s1, "body": body, "citations": sids(s)}
                     for n, (t, sub, era, reg, tag, who, s1, body, s) in enumerate(STORIES)]
    # A picture that shows or names someone living, or possibly living, is held back from the public export.
    shy = lambda m: any(PEOPLE[x]["living"] is not False for x in m[2].split()) or any(name(x) in m[3] for x in living)
    media = [{"id": f"media_{n}", "category": c, "src": f"evidence/item-{n}.png", "mimeType": "image/png", "privateCaption": cap, "mentions": pids(who), "exifStripped": True, "sourceId": src[s]}
             for n, (_, c, who, cap, s) in enumerate(PICTURES)]
    ar["media"] = [m for m, row in zip(media, PICTURES) if not shy(row)]
    raw.write_text(json.dumps(ar, ensure_ascii=False, indent=1))

    cli("audit", f"--input={raw}")
    cli("review-deceased", f"--input={raw}", f"--out={rev}", f"--reviewer={REVIEWER}")
    cli("export", f"--input={rev}", f"--out={tmp}", "--mode=public-strict")
    b = json.loads(tmp.read_text())
    b["corridors"] = [c for c in b["corridors"] if (c["fromLabel"], c["toLabel"]) not in NOT_JOURNEYS]

    # The gate. Runs on the public version, before any living name is put back.
    text = json.dumps(b, ensure_ascii=False)
    secret = {name(i) for i in living} | {PEOPLE[i]["he"] for i in living if PEOPLE[i].get("he")} | set(PRIVATE_WORDS)
    leaks = sorted(w for w in secret if w in text)
    blanked = sorted(set(re.findall(r".{40}\[(?:living relative|redacted|street)[^\"]{0,30}", text)))
    short = {k: (len(b[k]), n) for k, n in {"stories": len(STORIES), "mysteries": len(QUESTIONS), "media": len(ar["media"])}.items() if len(b[k]) != n}
    tmp.unlink()
    if leaks or blanked or short:
        sys.exit(f"STOPPED, the last good version is kept.\n living names in public text: {leaks}\n blanked by Found: {blanked}\n went missing (got, want): {short}")

    def finish(b, he):
        tr = (lambda x: HE.get(x, x)) if he else (lambda x: x)
        if he:
            table = {**{summary(i): summary(i, tr) for i in PEOPLE}, **{name(i): p["he"] for i, p in PEOPLE.items() if p.get("he")}}
            def walk(n):
                if isinstance(n, dict):
                    o = {k: walk(v) for k, v in n.items()}
                    if isinstance(o.get("text"), str) and "contentHash" in o: o["contentHash"] = fnv(o["text"])
                    return o
                if isinstance(n, list): return [walk(v) for v in n]
                return table.get(n, HE.get(n, n)) if isinstance(n, str) else n
            b = walk(b)
        if SHOW_LIVING:
            src_by = {s["title"]: s["id"] for s in b["sources"]}
            for p in b["people"]:
                if not p.pop("isRedactedPlaceholder", None): continue
                i, d = p["id"][2:], PEOPLE[p["id"][2:]]
                p["displayName"] = d["he"] if he and d.get("he") else name(i)
                p["nameVariants"] = [x for x in (name(i), d.get("he")) if x and x != p["displayName"]]
                if d["sex"] in "MF": p["sex"] = d["sex"]
                if d["living"] is None:          # nobody knows: give back what is known, say it is open
                    p.update(isLiving=False, researchStatus="partial", summary=summary(i, tr),
                             sourceIds=[src_by[tr(SOURCES[s][0])] for s in dict.fromkeys(s for _, s in d["facts"]) if tr(SOURCES[s][0]) in src_by])
            b["projectionMode"] = "family-passcode"; b["stats"]["livingRedactedCount"] = 0
            for m, row in zip(media, PICTURES):
                if shy(row) and SOURCES[row[4]][0] and tr(SOURCES[row[4]][0]) in src_by:
                    b["media"].append({k: m[k] for k in ("id", "category", "src", "mimeType", "mentions", "sourceId")} | {"caption": tr(m["privateCaption"])})
            b["stats"]["mediaCount"] = len(b["media"])
        return b

    for f in (OUT / "evidence").iterdir(): f.unlink()      # no picture stays behind from an earlier build
    he_b, en_b = finish(json.loads(json.dumps(b)), True), finish(b, False)
    for m in en_b["media"]:                                # redrawn, so no hidden data (place, camera) is left in it
        im = Image.open(ROOT / PICTURES[int(m["id"][6:])][0]).convert("RGB")
        new = Image.new("RGB", im.size); new.paste(im); new.save(OUT / m["src"])
    (OUT / "published-bundle.he.json").write_text(json.dumps(he_b, ensure_ascii=False))
    out.write_text(json.dumps(en_b, ensure_ascii=False))
    (DATA / "people.json").write_text(json.dumps({"start": START, "sources": SOURCES, "people": [
        {"id": i, "name": name(i), **{k: v for k, v in p.items() if k not in ("given", "surname")}, "parents": [x for x in parents.get(i, ()) if x]} for i, p in PEOPLE.items()]}, ensure_ascii=False, indent=1))
    up, todo = set(), [START]
    while todo:
        for q in filter(None, parents.get(todo.pop(), ())): up.add(q); todo.append(q)
    # What changed lately, newest first: the site shows it behind a "what is new" button.
    # Add a line here with every finding or document you put in, newest first.
    (DATA / "updates.json").write_text(json.dumps([
        {"date": "2026-12-31", "he": "דוגמה: מצבה חדשה נמצאה, ושם האב נכנס לעץ.", "en": "Example: a headstone was found, and the father's name went into the tree."},
    ], ensure_ascii=False, indent=1))
    print(f"OK: {len(PEOPLE)} people, {len(up)} direct ancestors, {len(en_b['media'])} pictures, living people {'shown' if SHOW_LIVING else 'hidden'}, {len(missing)} texts without Hebrew")


if __name__ == "__main__": main()
