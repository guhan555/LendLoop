const MAX_BODY_BYTES = 16 * 1024;
const BODY_TIMEOUT_MS = 5_000;

export class BodyError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Count raw bytes as they arrive. Content-Length is only an early rejection hint.
export async function readBoundedBody(request: Request): Promise<string> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES)) {
    void request.body?.cancel().catch(() => {});
    throw new BodyError(/^\d+$/.test(length) ? 413 : 400, "Invalid or oversized body");
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const deadline = Date.now() + BODY_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BodyError(408, "Body read timed out")), BODY_TIMEOUT_MS);
  });
  async function read() {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      if (Date.now() >= deadline) throw new BodyError(408, "Body read timed out");
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new BodyError(413, "Payload too large");
      if (value.byteLength) chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    // Preserve the exact UTF-8 bytes for HMAC verification; reject malformed UTF-8.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  }
  try {
    return await Promise.race([read(), timeout]);
  } catch (error) {
    if (error instanceof BodyError) throw error;
    throw new BodyError(400, "Invalid request body");
  } finally {
    clearTimeout(timer);
    // Do not wait on a slow sender's cancellation before returning an error.
    void reader.cancel().catch(() => {});
  }
}
