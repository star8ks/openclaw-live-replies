import test from "node:test";
import assert from "node:assert/strict";
import { LiveReply, modelFooter } from "../dist/src/live-reply.js";
import { Progress, triggerQuote, duration, publicText } from "../dist/src/display.js";

const frame = (text = "原消息") => ({
  headers: { req_id: "fixture" },
  body: {
    msgtype: "text",
    chattype: "single",
    chatid: "room",
    from: { userid: "sender" },
    text: { content: text },
    quote: { text: { content: "older" } },
  },
});
function make(overrides = {}, input = frame(), enabled = true) {
  const frames = [];
  const wsClient = {
    isConnected: true,
    replyStream: async (f, id, text, end) => frames.push({ id, text, end }),
    sendMessage: async (to, p) => frames.push({ to, text: p.markdown.content, end: true }),
    ...overrides,
  };
  const reply = LiveReply.begin({ frame: input, streamId: "same", runtime: {}, wsClient, enabled });
  return { frames, reply, opts: reply.options };
}
for (const [type, label] of Object.entries({
  video: "视频",
  file: "文件",
  image: "图片",
  voice: "语音",
  mixed: "图文",
})) {
  test(type + " never follows quoted media", () =>
    assert.equal(triggerQuote({ ...frame().body, msgtype: type }), "> 【" + label + "】\n\n"),
  );
}
test("trigger stays on current mention and never pings or embeds markup", () => {
  assert.equal(triggerQuote(frame("@机器人").body), "> 【提及机器人】\n\n");
  assert.equal(triggerQuote({ msgtype: "event" }), "");
  assert.equal(triggerQuote(frame("密码:abc").body), "> 【消息内容已隐藏】\n\n");
  assert.equal(triggerQuote(frame("https://example.invalid").body), "> 【消息内容已隐藏】\n\n");
  assert.doesNotMatch(
    triggerQuote(frame("<@all>\n# [evil](link)\u202e" + "😀".repeat(100)).body).slice(2),
    /[<>#@()\u202e]|older/u,
  );
  assert.equal(
    triggerQuote({
      msgtype: "mixed",
      mixed: { msg_item: [{ msgtype: "image" }, { msgtype: "text", text: { content: "现在" } }] },
    }),
    "> 现在\n\n",
  );
});
test("public snapshots dedupe in order and ignore private fields and late events", () => {
  const p = new Progress();
  const say = (itemId, progressText, phase = "end") =>
    p.push({ kind: "preamble", itemId, phase, progressText });
  say("a", "第一", "update");
  say("a", "第一段");
  say("a", "private");
  say("b", "第一段");
  p.push({ kind: "tool", name: "exec", itemId: "1", args: { command: "private" } });
  p.push({ kind: "tool", name: "read", itemId: "2", meta: "private" });
  p.push({ kind: "tool", name: "exec", itemId: "1", phase: "end" });
  assert.equal(p.preview(""), "第一段\n\n📖 正在读取文件");
  say("c", "第二段");
  p.push({ kind: "tool", name: "read", itemId: "2", phase: "start" });
  p.push({ kind: "preamble", itemId: "d", hideFromChannelProgress: true, progressText: "private" });
  assert.equal(p.preview(""), "第一段\n\n第二段\n\n正在处理…");
  for (const bad of [
    "<think>private",
    "<analysis>private",
    "token=private",
    "curl private",
    "```bash\nprivate\n```",
  ])
    assert.equal(publicText(bad), "");
});
test("same footer cases as Feishu", () => {
  for (const [provider, model, thinkLevel, want] of [
    ["vendor", "vendor/org/model-latest", "high", "vendor/org/model-latest high"],
    ["vendor", "model", undefined, "vendor/model"],
    ["", "model", "low", "model low"],
    ["vendor", "", "high", ""],
    ["vendor", "<unsafe>", "high", ""],
    ["openai", "openai/openai/model", "off", "openai/model off"],
  ])
    assert.equal(modelFooter({ provider, model, thinkLevel }), want);
  assert.equal(duration(69000), "用时 1 分 9 秒");
  assert.equal(duration(60001), "用时 1 分 0 秒");
});
test("once only, actual fallback model, late progress ignored, same quote", async () => {
  const { frames, reply, opts } = make();
  opts.onModelSelected({ provider: "old", model: "old" });
  opts.onModelSelected({ provider: "openai", model: "gpt-6.3-astra", thinkLevel: "high" });
  opts.onItemEvent({ kind: "preamble", progressText: "准备" });
  await Promise.all([reply.finish("> 原消息\n\n成功"), reply.cancel()]);
  opts.onToolStart({ name: "exec" });
  opts.onItemEvent({ kind: "preamble", progressText: "迟到" });
  assert.equal(frames.length, 2);
  assert.equal(frames[0].end, false);
  assert.equal(frames[1].end, true);
  assert.equal(
    frames[1].text,
    "> 原消息\n\n成功\n\n用时 0 秒\n\n---\n\n> openai/gpt-6.3-astra high",
  );
  assert.match(opts.prepareQueuedOriginReply({ text: "队列" }).text, /^> 原消息\n\n队列/u);
});
test("whole UTF-8 progress preserved across all failure pages, including expiry", async () => {
  const { frames, reply, opts } = make({
    replyStream: async () => {
      throw { errcode: 846608 };
    },
  });
  const body = "😀文".repeat(7000);
  opts.onItemEvent({ kind: "preamble", progressText: body });
  opts.onAgentRunTerminalOutcome("failed");
  await reply.finish("");
  assert.equal(frames.length, 3);
  assert.ok(
    frames.every(
      (f) =>
        f.to === "room" && Buffer.byteLength(f.text) <= 20480 && f.text.startsWith("> 原消息\n\n"),
    ),
  );
  assert.equal(
    frames
      .map((f) => f.text.slice(7))
      .join("")
      .split("\n\n未能")[0],
    body,
  );
});
for (const outcome of ["failed", "aborted", "cancel"]) {
  test("terminal " + outcome + " retains history and removes busy state", async () => {
    const { frames, reply, opts } = make();
    opts.onItemEvent({ kind: "preamble", progressText: "已完成第一步" });
    if (outcome === "cancel") await reply.cancel();
    else {
      opts.onAgentRunTerminalOutcome(outcome);
      await reply.finish("");
    }
    assert.match(frames.at(-1).text, /已完成第一步\n\n(已取消|未能)/u);
    assert.doesNotMatch(frames.at(-1).text, /正在处理/u);
  });
}
test("retry uses identical final and stream, recovery from disconnection", async () => {
  const sent = [];
  const { reply } = make({
    replyStream: async (f, id, text, end) => {
      if (end) {
        sent.push({ id, text });
        if (sent.length === 1) throw new Error("disconnect");
      }
    },
  });
  await reply.finish("回答");
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
});
test("disabled progress and event deliveries do not synthesize extra frames", async () => {
  const a = make({}, frame(), false);
  await a.reply.finish("结束");
  assert.equal(a.frames.length, 1);
  const b = make({}, { ...frame(), body: { ...frame().body, msgtype: "event" } });
  await b.reply.finish("事件");
  assert.equal(b.frames.length, 1);
  assert.ok(b.frames[0].text.startsWith("事件"));
});
test("stream lifetime rollover closes preview and delivers final only once", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  const { frames, reply } = make();
  t.mock.timers.tick(570000);
  await reply.finish("最终");
  assert.equal(frames.length, 3);
  assert.equal(frames[1].end, true);
  assert.equal(frames[2].to, "room");
  assert.match(frames[2].text, /用时 9 分 30 秒/u);
});

const group = () => ({ ...frame(), body: { ...frame().body, chattype: "group" } });
test("group stream retains the exact frame, authored quotes and model footer across pages", async () => {
  const input = group();
  const sent = [];
  const { frames, reply, opts } = make({
    replyStream: async (f, id, text, end) => sent.push({ f, id, text, end }),
  }, input);
  opts.onModelSelected({ model: "example" });
  const answer = "> 原消息\n\n" + "完整正文".repeat(4000);
  await reply.ask("请选择");
  await reply.finish(answer);
  assert.ok(sent.every(({ f, id }) => f === input && id === "same"));
  assert.deepEqual(sent.map(x => x.end), [false, false, true]);
  assert.equal(sent[0].text, "正在处理…");
  assert.equal(sent[1].text, "请选择");
  assert.ok(frames.length && frames.every(x => x.to === "room"));
  const pages = [sent.at(-1), ...frames];
  assert.ok(pages.every(x => Buffer.byteLength(x.text) <= 20480));
  assert.equal(pages.map(x => x.text).join(""), answer + "\n\n用时 0 秒\n\n---\n\n> example");
  assert.match(opts.prepareQueuedOriginReply({ text: "> 正文" }).text, /^> 正文\n\n用时/u);
  assert.match(opts.prepareQueuedOriginReply({ text: "secret", isError: true }).text, /^未能完成本次处理。\n\n用时/u);
});
for (const errcode of [846605, 846608]) {
  test("group fallback omits trigger across failure pages " + errcode, async () => {
    const { frames, reply, opts } = make({
      replyStream: async () => { throw { errcode }; },
    }, group());
    const history = "😀文".repeat(7000);
    opts.onItemEvent({ kind: "preamble", progressText: history });
    opts.onAgentRunTerminalOutcome("failed");
    await reply.finish("");
    assert.ok(frames.every(x => x.to === "room" && Buffer.byteLength(x.text) <= 20480));
    assert.equal(frames.map(x => x.text).join(""), history + "\n\n未能完成本次处理。\n\n用时 0 秒");
  });
}
