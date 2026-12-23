import { HttpError } from "./http.js";
import { getSession } from "./auth.js";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

export async function handleMedia(request, env, pathname) {
  if (pathname.startsWith("/media/") && request.method === "GET") {
    const key = pathname.slice("/media/".length);
    if (!/^[0-9a-f-]{36}\.(?:jpg|png|webp|gif)$/iu.test(key)) throw new HttpError(404, "Image not found.");
    const object = await env.MEDIA.get(key);
    if (!object) throw new HttpError(404, "Image not found.");
    const headers = new Headers({
      "Content-Type": object.httpMetadata?.contentType || "application/octet-stream",
      "Content-Length": String(object.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      ETag: object.httpEtag,
    });
    if (request.headers.get("if-none-match") === object.httpEtag) return new Response(null, { status: 304, headers });
    return new Response(object.body, { headers });
  }

  if (pathname === "/api/admin/media" && request.method === "POST") {
    if (!await getSession(request, env)) throw new HttpError(401, "Sign in to continue.");
    const type = (request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
    const extension = TYPES.get(type);
    if (!extension) throw new HttpError(415, "Use a JPEG, PNG, WebP, or GIF image.");
    const length = Number(request.headers.get("content-length"));
    if (!Number.isSafeInteger(length) || length <= 0) throw new HttpError(411, "The upload size must be provided.");
    if (length > MAX_IMAGE_BYTES) throw new HttpError(413, "Images must be 8 MB or smaller.");
    if (!request.body) throw new HttpError(400, "Choose an image to upload.");

    const key = `${crypto.randomUUID()}.${extension}`;
    await env.MEDIA.put(key, request.body, {
      httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" },
    });
    return Response.json({ url: `/media/${key}` }, { status: 201, headers: { "Cache-Control": "no-store" } });
  }

  throw new HttpError(404, "Not found.");
}
