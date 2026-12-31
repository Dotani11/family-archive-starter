"""The safety stops really stop. Run: python3 build/test_build.py   (does not touch your data)"""
import build, copy, sys
def stops(change, words):
    keep = {k: copy.deepcopy(getattr(build, k)) for k in ("PEOPLE", "SOURCES", "FAMILIES", "START")}
    try:
        change(build)
        try: build.check()
        except SystemExit as e: assert words in str(e), e
        else: raise AssertionError(f"did not stop: {words}")
    finally:
        for k, v in keep.items(): setattr(build, k, v)
first = next(iter(build.PEOPLE))
stops(lambda b: b.PEOPLE[first].update(facts=[]), "no fact, so no source")
stops(lambda b: b.PEOPLE[first].update(facts=[("x", "NOPE")]), "there is no source NOPE")
stops(lambda b: b.PEOPLE[first].update(living=True, died=("1900", "")), "marked alive and dead")
stops(lambda b: b.PEOPLE[first].update(born=("1900", "Nowhereville")), "to PLACES")
stops(lambda b: b.FAMILIES.append((None, None, ["I999"])), "there is no person I999")
stops(lambda b: b.SOURCES.update(ZZ=("t", "d", "")), "cites ZZ")
print("ok: every stop stops")
