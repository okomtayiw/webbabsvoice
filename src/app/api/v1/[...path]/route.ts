import type { NextRequest } from "next/server";

async function forward(request: NextRequest) {
  const origin = process.env.AUDIO_API_ORIGIN;
  if (!origin) return new Response(null, { status: 503 });

  const path = request.nextUrl.pathname;
  const post = request.method === "POST";
  const allowed = post
    ? /^\/api\/v1\/audio\/separate(-youtube)?$/
    : /^\/api\/v1\/jobs\/[\w-]+(\/result|\/files\/[\w-]+(\.mp3)?)?$/;
  if (!allowed.test(path)) return new Response(null, { status: 404 });
  if (post && request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response(null, { status: 403 });
  }

  // Stream multipart uploads without parsing large files into memory.
  const options: RequestInit & { duplex?: "half" } = {
    method: request.method,
    cache: "no-store",
    redirect: "error",
    signal: request.signal,
  };
  if (post) {
    options.body = request.body;
    options.duplex = "half";
    options.headers = { "Content-Type": request.headers.get("content-type") ?? "" };
  }

  try {
    const upstream = await fetch(origin + path + request.nextUrl.search, options);
    if (!upstream.ok) return new Response(null, { status: upstream.status });
    const headers = { "Cache-Control": "no-store" };
    if (path.includes("/files/")) {
      const audio = new Headers(headers);
      audio.set("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
      const length = upstream.headers.get("content-length");
      if (length && !upstream.headers.has("content-encoding")) audio.set("Content-Length", length);
      return new Response(upstream.body, { headers: audio });
    }
    // Keep server addresses out of job and track URLs.
    const json = JSON.parse((await upstream.text()).replaceAll(origin, ""));
    return Response.json(json, {
      status: upstream.status,
      headers,
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}

export { forward as GET, forward as POST };
