"""Copy the built Found app and the family bundle into site/, which Netlify serves behind Google sign-in."""
import json, os, shutil
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
FOUND = Path(os.environ.get("FOUND_DIR", ROOT / "found"))
APP, SRC, SITE = FOUND / "apps/web/build", FOUND / ".local-data/local-preview", ROOT / "site"
shutil.rmtree(SITE, ignore_errors=True)
shutil.copytree(APP, SITE, ignore=shutil.ignore_patterns("_worker.js", "demo", "local-preview", "family"))
(SITE / "_redirects").write_text("/*  /index.html  200\n")
(SITE / "robots.txt").write_text("User-agent: *\nDisallow: /\n")
(SITE / "family/evidence").mkdir(parents=True)
for name in ("published-bundle.json", "published-bundle.he.json"):
    b = json.loads((SRC / name).read_text())
    for m in b["media"]:
        jpg = m["src"].removesuffix(".png") + ".jpg"
        if not (SITE / "family" / jpg).exists():   # JPEG: the PNG scans are far too heavy for a phone
            Image.open(SRC / m["src"]).convert("RGB").save(SITE / "family" / jpg, quality=90)
        m.update(src=jpg, mimeType="image/jpeg")
    (SITE / "family" / name).write_text(json.dumps(b, ensure_ascii=False))
shutil.copy(ROOT / "data/updates.json", SITE / "family/updates.json")   # the "what is new" list
print("site ready:", len(b["people"]), "people,", len(b["media"]), "pictures")

# What the chat box may read (netlify/ask.js). It is bundled into the function and never served as a file.
_he = {p["id"]: p["displayName"] for p in b["people"]}   # b is the Hebrew bundle here, the last one in the loop
_b = json.loads((SITE / "family/published-bundle.json").read_text())
_place = {p["id"]: p["canonicalName"] for p in _b["places"]}
_open = {m["personId"]: {"question": m["prompt"], "wouldAnswerIt": m["whatWouldUnlock"]} for m in _b["mysteries"]}
(ROOT / "netlify/ask-data.json").write_text(json.dumps({"home": _b["probandId"], "people": [{
    "id": p["id"], "name": p["displayName"], "he": _he[p["id"]], "sex": p.get("sex", ""),
    "born": p.get("birth", {}).get("raw", ""), "died": p.get("death", {}).get("raw", ""),
    "bornAt": _place.get(p.get("birthPlaceId"), ""), "diedAt": _place.get(p.get("deathPlaceId"), ""),
    "living": bool(p.get("isLiving")), "side": "", "evidence": p.get("epistemic", ""),
    "notes": p.get("summary", ""), "open": _open.get(p["id"])} for p in _b["people"]],
    "links": [[r["fromId"], r["toId"], r["kind"], r["epistemic"]] for r in _b["relationships"]],
}, ensure_ascii=False))
