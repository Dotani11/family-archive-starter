// Run: bun test netlify/test   (no network: Claude is faked, the real SDK runs)
import { expect, test, beforeEach, mock } from "bun:test";
let counts, broken;
mock.module("@netlify/blobs", () => ({ getStore: () => ({
  get: async (k) => { if (broken) throw new Error("down"); return counts[k] ?? null; }, setJSON: async (k, v) => { counts[k] = v; } }) }));
mock.module("../ask-data.json", () => ({ default: { home: "p_1", links: [["p_2", "p_1", "biological_parent", "documented"], ["p_3", "p_2", "spouse", "likely"]],
  people: ["p_1", "p_2", "p_3", "p_9"].map((id) => ({ id, name: "N" + id, he: "", sex: "F", born: "", died: "", side: "S", notes: id === "p_9" ? "Plain words here. ".repeat(1000) + "The rare Zhitomir ledger." : "Short note." })) } }));
let vars, sent, replies;
globalThis.Netlify = { env: { get: (k) => vars[k] } };
const { ask, chain, run } = await import("../ask.js");
const O = "https://site.test";
const sse = (stop, blocks) => new Response([
  { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
  ...blocks.flatMap((b, index) => [
    { type: "content_block_start", index, content_block: b.type === "text" ? { type: "text", text: "" } : { ...b, input: {} } },
    { type: "content_block_delta", index, delta: b.type === "text" ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } },
    { type: "content_block_stop", index }]),
  { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 2 } }, { type: "message_stop" },
].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
beforeEach(() => { counts = {}; broken = false; vars = { CLAUDE_API_KEY: "k" }; sent = []; replies = [];
  globalThis.fetch = async (u, init) => { const r = new Request(u, init); sent.push({ url: r.url, key: r.headers.get("authorization"), body: await r.json() }); return replies.shift()(); }; });
const user = (content) => ({ role: "user", content });
const post = (messages, { origin = O, email = "A@x.com", method = "POST" } = {}) => {
  const url = new URL(O + "/api/ask");
  return ask(new Request(url, { method, headers: { origin }, ...(method === "POST" && { body: JSON.stringify({ messages }) }) }), url, email);
};

test("looks things up, then answers", async () => {
  replies = [() => sse("tool_use", [{ type: "tool_use", id: "t1", name: "connection", input: { from: "p_1", to: "p_3" } }, { type: "tool_use", id: "t2", name: "read_people", input: { ids: ["nope"] } }]),
    () => sse("end_turn", [{ type: "text", text: "[[p_3|Np_3]] is" }, { type: "text", text: " your stepmother." }])];
  const r = await post([user("Who is p_3?")]);
  expect(await r.text()).toBe("[[p_3|Np_3]] is your stepmother.");
  expect(sent.map((s) => [new URL(s.url).host, s.key])).toEqual([["api.anthropic.com", "Bearer k"], ["api.anthropic.com", "Bearer k"]]);
  const [ok, bad] = sent[1].body.messages.at(-1).content;
  expect(ok.content).toContain("parent of the person before: Np_2 (p_2) [biological_parent, documented]"); expect(ok.content).toContain("spouse");
  expect(bad.is_error).toBe(true);
  expect(sent[0].body.system[0].text).toContain("p_9|Np_9||F|||S|||NO PROVEN LINK");
});
test("no chain is invented", () => { expect(chain("p_1", "p_9")).toBe(null); expect(run("connection", { from: "p_1", to: "p_9" })).toContain("No recorded link"); });
test("long notes are cut but searchable", () => {
  expect(run("read_people", { ids: ["p_9"] }).length).toBeLessThan(10000);
  expect(run("search_notes", { words: "zhitomir ledger" }).split("\n\n")[0]).toContain("rare Zhitomir");
  for (const bad of [["read_people", { ids: [] }], ["read_people", { ids: Array(13).fill("p_1") }], ["connection", { from: "p_1" }], ["search_notes", {}], ["other", {}]]) expect(() => run(...bad)).toThrow();
});
test("refused before anything is spent", async () => {
  expect((await post([user("x")], { origin: "https://evil.test" })).status).toBe(403);
  expect((await post(null, { method: "GET" })).status).toBe(405);
  for (const m of [null, [], [user(" ")], [user("x".repeat(4001))], [user("a"), user("b"), user("c")], [{ role: "assistant", content: "a" }], [user([{ type: "text", text: "a" }])]]) expect((await post(m)).status).toBe(400);
  vars = {}; expect((await post([user("x")])).status).toBe(503); vars = { CLAUDE_API_KEY: "k" };
  broken = true; expect((await post([user("x")])).status).toBe(503);
  expect(sent.length).toBe(0);
});
test("forty questions a day each", async () => {
  for (let i = 0; i < 40; i++) { replies = [() => sse("end_turn", [{ type: "text", text: "y" }])]; expect(await (await post([user("x")])).text()).toBe("y"); }
  expect((await post([user("x")], { email: "a@X.com" })).status).toBe(429); expect(sent.length).toBe(40);
  replies = [() => sse("end_turn", [{ type: "text", text: "y" }])]; expect((await post([user("x")], { email: "b@x.com" })).status).toBe(200);
});
test("a bad key and a cut answer are reported, never shown as an answer", async () => {
  replies = [() => Response.json({ type: "error", error: { type: "authentication_error", message: "no" } }, { status: 401 })];
  expect(await (await post([user("x")])).text()).toBe("\u0000bad_key");
  replies = [() => sse("max_tokens", [{ type: "text", text: "half" }])]; expect(await (await post([user("x")])).text()).toBe("half\u0000cut_short");
  replies = [() => sse("refusal", [])]; expect(await (await post([user("x")])).text()).toBe("\u0000no_answer");
});
