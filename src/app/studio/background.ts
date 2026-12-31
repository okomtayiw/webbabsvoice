export type PendingJob = { id: string; name: string };
const key = "babs:pending:v1";

// A suspended tab may be reloaded by the browser. Keep only its active job.
export function pendingJob(): PendingJob | undefined {
  try {
    const job = JSON.parse(sessionStorage.getItem(key) || "null");
    if (typeof job?.id === "string" && /^[\w-]+$/.test(job.id) && typeof job.name === "string") {
      return { id: job.id, name: job.name };
    }
  } catch { /* Storage may be disabled. */ }
}

export function savePending(job?: PendingJob) {
  try {
    if (job) sessionStorage.setItem(key, JSON.stringify(job));
    else sessionStorage.removeItem(key);
  } catch { /* Live monitoring still works without session storage. */ }
}

export function waitForPoll(signal: AbortSignal, delay = 3000) {
  signal.throwIfAborted();
  return new Promise<void>(resolve => {
    const timer = window.setTimeout(done, delay);
    function visible() {
      if (!document.hidden) done();
    }
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", done);
      window.removeEventListener("pageshow", done);
      resolve();
    }
    signal.addEventListener("abort", done);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", done);
    window.addEventListener("pageshow", done);
  });
}
