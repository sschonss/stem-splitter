const CACHE_NAME = "stem-splitter-onnx-v3";

export async function warmModelCache(
  url: string,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<void> {
  const cache = await caches.open(CACHE_NAME);
  if (await cache.match(url)) {
    const hit = await cache.match(url);
    if (hit) {
      const buf = await hit.arrayBuffer();
      onProgress(buf.byteLength, buf.byteLength);
    }
    return;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar modelo: HTTP ${res.status}`);
  const totalHeader = res.headers.get("content-length");
  const total = totalHeader ? parseInt(totalHeader, 10) : null;
  if (total && res.body) {
    const reader = res.body.getReader();
    const combined = new Uint8Array(total);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      combined.set(value, offset);
      offset += value.byteLength;
      onProgress(offset, total);
    }
    await cache.put(
      url,
      new Response(combined, {
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(total),
        },
      }),
    );
    return;
  }
  const buf = await res.arrayBuffer();
  await cache.put(url, new Response(buf.slice(0), { headers: res.headers }));
  onProgress(buf.byteLength, total ?? buf.byteLength);
}

export async function openCachedModelBlobUrl(url: string): Promise<string | null> {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(url);
  if (!hit) return null;
  return URL.createObjectURL(await hit.blob());
}