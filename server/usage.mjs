import { AsyncLocalStorage } from "node:async_hooks";

// One ledger per admin operation, including rejected drafts and automatic retries.
// Retain provider metrics only. Never store prompts, photos or generated text here.
const context = new AsyncLocalStorage();
export function withUsage(entries, step, task) {
  const previous = entries.findLast((call) => call.step === step);
  const attempt = (previous?.attempt || 0) + 1;
  return context.run({ entries, step, attempt, seen: new Set() }, task);
}

export function trackCall(name, model) {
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
  state.seen.add(name);
  state.entries.push(entry);
  return (response, result) => {
    entry.status = response.status;
    entry.elapsedMs = Date.now() - entry.at;
    entry.requestId = response.headers.get("x-request-id");
    entry.model = result.model || model;
    entry.usage = result.usage ?? null;
  };
}
