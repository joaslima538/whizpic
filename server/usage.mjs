import { AsyncLocalStorage } from "node:async_hooks";

// One ledger per admin operation, including rejected drafts and automatic retries.
// Retain provider metrics only. Never store prompts, photos or generated text here.
const context = new AsyncLocalStorage();
export function withUsage(entries, step, task, privateTrace) {
  const previous = entries.findLast((call) => call.step === step);
  const attempt = (previous?.attempt || 0) + 1;
  return context.run(
    { entries, step, attempt, privateTrace, seen: new Set() },
    task,
  );
}

export function trackCall(name, model, body) {
  const state = context.getStore();
  if (!state) return;
  const entry = {
    step: state.step,
    name,
    model,
    attempt: state.attempt,
    repeat:
      state.attempt > 1 ||
      (name !== "whizpic_reference" && state.seen.has(name)) ||
      name === "whizpic_book_retry" ||
      name === "whizpic_revision",
    at: Date.now(),
    status: "unknown",
  };
  // Only the encrypted book record receives instructions. Public APIs,
  // aggregate metrics and exported usage reports never include the trace.
  if (state.privateTrace) {
    const instruction =
      body instanceof FormData
        ? body.get("prompt")
        : typeof body === "string"
          ? JSON.parse(body).instructions
          : null;
    if (instruction)
      state.privateTrace.push({ call: state.entries.length, instruction });
  }
  state.seen.add(name);
  state.entries.push(entry);
  return (response, result) => {
    entry.status = response?.status || "unknown";
    entry.elapsedMs = Date.now() - entry.at;
    if (!response) return;
    entry.requestId = response.headers.get("x-request-id");
    entry.model = result.model || model;
    entry.usage = result.usage ?? null;
  };
}
