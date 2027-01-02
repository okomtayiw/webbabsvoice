import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import { pool, download, percent } from "./downloads.ts";

const signal = new AbortController().signal;
const item = { stem: "bass", filename: "bass.mp3", fileSize: 10, contentType: "audio/mpeg",
  url: "https://example.com/api/v1/jobs/test/files/bass?key=1" };
globalThis.location = { origin: "https://example.org" };

test("five tracks use at most three workers", async () => {
  let active = 0, peak = 0;
  const seen = [];
  await pool([1,2,3,4,5], signal, async id => {
    seen.push(id);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 10));
    active--;
  });
  assert.equal(peak, 3);
  assert.deepEqual(seen, [1,2,3,4,5]);
});

test("progress falls back to metadata and preserves filename, MIME and query", async t => {
  const row = { item };
  const values = [];
  t.mock.method(axios, "get", async (path, options) => {
    assert.equal(path, "/api/v1/jobs/test/files/bass?key=1");
    options.onDownloadProgress({ loaded: 6 });
    return { data: new Blob(["0123456789"]), headers: {} };
  });
  const file = await download(row, "test", signal, () => values.push(percent(row.loaded, row.total)));
  assert.deepEqual(values, [0,60]);
  assert.equal(file.name, item.filename);
  assert.equal(file.type, item.contentType);
  assert.equal(file.size, 10);
});

for (const [status, attempts] of [[404,1],[500,3],[408,3],[0,3]]) {
  test("attempt limit for HTTP/network " + status, async t => {
    const get = t.mock.method(axios, "get", async () => {
      throw new axios.AxiosError("failure", "ERR_NETWORK", undefined, undefined, status ? { status } : undefined);
    });
    await assert.rejects(download({ item }, "test", signal, () => {}));
    assert.equal(get.mock.callCount(), attempts);
  });
}

test("abort stops retry and queued downloads", async t => {
  const job = new AbortController();
  const get = t.mock.method(axios, "get", async (_path, options) => {
    assert.equal(options.signal, job.signal);
    job.abort();
    throw new Error();
  });
  await pool([1,2,3,4,5], job.signal, async () => {
    await assert.rejects(download({ item }, "test", job.signal, () => {}), { name: "AbortError" });
  });
  assert.equal(get.mock.callCount(), 1);
});
