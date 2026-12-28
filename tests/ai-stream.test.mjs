import test from "node:test";
import assert from "node:assert/strict";
import { aiService } from "../src/lib/ai/client.ts";

test("AI chat stream exposes provider deltas before the done event", async (t) => {
  const originalFetch = globalThis.fetch;
  let streamController;
  globalThis.fetch = async () => new Response(new ReadableStream({ start(controller) { streamController = controller; } }), {
    headers: { "Content-Type": "text/event-stream" },
  });
  t.after(() => { globalThis.fetch = originalFetch; });

  let responseDone = false;
  let resolveFirstDelta;
  const firstDelta = new Promise((resolve) => { resolveFirstDelta = resolve; });
  const deltas = [];
  const request = aiService.chatStream(
    { message: "stream this" },
    new AbortController().signal,
    () => {},
    (text) => { deltas.push(text); resolveFirstDelta(); },
    () => { responseDone = true; },
  );

  const encoder = new TextEncoder();
  streamController.enqueue(encoder.encode('event: meta\ndata: {"conversationId":"conversation-1","title":"Streaming"}\n\n'));
  streamController.enqueue(encoder.encode('event: delta\ndata: {"text":"مرحبا "}\n\n'));
  await firstDelta;
  assert.deepEqual(deltas, ["مرحبا "]);
  assert.equal(responseDone, false, "the first text delta is delivered while the stream is still open");

  streamController.enqueue(encoder.encode('event: delta\ndata: {"text":"world"}\n\nevent: done\ndata: {}\n\n'));
  streamController.close();
  const result = await request;
  assert.deepEqual(deltas, ["مرحبا ", "world"]);
  assert.equal(responseDone, true);
  assert.equal(result.conversationId, "conversation-1");
});
