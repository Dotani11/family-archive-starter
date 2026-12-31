// Runs on every publish. Nobody's close family may be missing from their tree (a real family noticed cousins missing from the page, so this check exists).
import { expect, test } from "bun:test";
const found = process.env.FOUND_DIR ?? `${import.meta.dir}/../found`;
const { computeTreeLayout } = await import(`${found}/apps/web/src/lib/engine/tree-layout.ts`);
const bundle = await Bun.file(`${found}/.local-data/local-preview/published-bundle.json`).json();

const couple = (r: any) => r.kind === "spouse" || r.kind === "partner";
const rels: any[] = bundle.relationships;
const parents = (id: string) => rels.filter((r) => !couple(r) && r.toId === id).map((r) => r.fromId);
const children = (id: string) => rels.filter((r) => !couple(r) && r.fromId === id).map((r) => r.toId);
const spouses = (id: string) => rels.filter((r) => couple(r) && (r.fromId === id || r.toId === id)).map((r) => (r.fromId === id ? r.toId : r.fromId));
const siblings = (id: string) => parents(id).flatMap(children);
const name = new Map<string, string>(bundle.people.map((p: any) => [p.id, p.displayName]));

for (const orientation of ["horizontal", "vertical"]) {
  test(`every person's tree shows their close family, ${orientation}`, () => {
    const missing: string[] = [], overlap: string[] = [];
    for (const { id } of bundle.people) {
      const { nodes } = computeTreeLayout(bundle, { perspective: "hourglass", rootPersonId: id, orientation, maxGenerationsUp: 2, maxGenerationsDown: 2 });
      const shown = new Set(nodes.map((n: any) => n.personId));
      const near = [id, ...spouses(id)];
      const want = [...near, ...near.flatMap((p) => [...parents(p), ...parents(p).flatMap(siblings).flatMap((a) => [a, ...spouses(a), ...children(a)]), ...siblings(p), ...siblings(p).flatMap(spouses)]), ...children(id), ...children(id).flatMap(spouses), ...spouses(id).flatMap(children)];
      for (const w of new Set(want)) if (!shown.has(w)) missing.push(`${name.get(w)} missing from the tree of ${name.get(id)}`);
      nodes.forEach((a: any, i: number) => nodes.slice(i + 1).forEach((b: any) => {
        if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) overlap.push(`${name.get(a.personId)} covers ${name.get(b.personId)} in the tree of ${name.get(id)}`);
      }));
    }
    expect(missing).toEqual([]);
    expect(overlap).toEqual([]);
  });
}

test("nobody in the archive is left unconnected", () => {
  const seen = new Set([bundle.probandId]), todo = [bundle.probandId];
  while (todo.length) { const id = todo.pop()!; for (const n of [...parents(id), ...children(id), ...spouses(id)]) if (!seen.has(n)) { seen.add(n); todo.push(n); } }
  expect(bundle.people.filter((p: any) => !seen.has(p.id)).map((p: any) => p.displayName)).toEqual([]);
});

for (const orientation of ["horizontal", "vertical"]) {
  test(`the whole-family view draws everyone once, every link, no overlaps, ${orientation}`, () => {
    const { nodes, edges } = computeTreeLayout(bundle, { perspective: "family", rootPersonId: bundle.probandId, orientation });
    expect(nodes.map((n: any) => n.personId).sort()).toEqual(bundle.people.map((p: any) => p.id).sort());
    const drawn = new Set(edges.flatMap((e: any) => [`${e.fromPersonId}>${e.toPersonId}`, ...(couple(e) ? [`${e.toPersonId}>${e.fromPersonId}`] : [])]));
    expect(rels.filter((r) => !drawn.has(`${r.fromId}>${r.toId}`))).toEqual([]);
    const gen = new Map(nodes.map((n: any) => [n.personId, n.generation]));
    expect(rels.filter((r) => gen.get(r.fromId) !== (gen.get(r.toId) as number) + (couple(r) ? 0 : 1))).toEqual([]);
    nodes.forEach((a: any, i: number) => nodes.slice(i + 1).forEach((b: any) =>
      expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false)));
    // No family's line runs along another family's.
    const at = new Map<string, number>(nodes.map((n: any) => [n.personId, orientation === "vertical" ? n.x + n.width / 2 : n.y + n.height / 2]));
    const lines = edges.filter((e: any) => !couple(e)).map((e: any) => {
      const from = edges.filter((o: any) => !couple(o) && o.toPersonId === e.toPersonId).map((o: any) => o.fromPersonId).sort();
      return { family: from.join("|"), level: gen.get(e.toPersonId), lane: e.lane, child: at.get(e.toPersonId)!, parents: from.reduce((sum: number, p: string) => sum + at.get(p)!, 0) / from.length };
    });
    expect(lines.filter((b: any) => lines.some((a: any) => a.family !== b.family && a.level === b.level && b.lane > a.lane && Math.abs(b.child - a.parents) < 3))).toEqual([]);
  });
}

test("the whole-family view keeps the home person beside their brothers and sisters", () => {
  const { nodes } = computeTreeLayout(bundle, { perspective: "family", rootPersonId: bundle.probandId });
  const row = nodes.filter((n: any) => n.generation === 0).sort((a: any, b: any) => a.y - b.y).map((n: any) => n.personId);
  const own = new Set([bundle.probandId, ...siblings(bundle.probandId)].flatMap((p) => [p, ...spouses(p)]));
  const at = row.flatMap((id: string, i: number) => (own.has(id) ? [i] : []));
  expect(at[at.length - 1] - at[0]).toBe(own.size - 1);
});
