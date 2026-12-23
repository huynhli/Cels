import { getSession, handleAuth } from "./auth.js";
import { handleMedia } from "./media.js";
import { handlePosts } from "./posts.js";
import { errorResponse, HttpError, isSameOrigin, json } from "./http.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    try {
      if (pathname === "/api/admin/import-access") {
        if (request.method !== "GET" || !await getSession(request, env)) {
          throw new HttpError(403, "Administrator access required.");
        }
        return json({ authorized: true });
      }

      if (request.method === "OPTIONS") return new Response(null, { status: 204 });
      if (pathname === "/health" && request.method === "GET") return json({ ok: true });

      if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
        throw new HttpError(403, "Requests must come from this site.");
      }

      if (pathname.startsWith("/media/") || pathname === "/api/admin/media") {
        return await handleMedia(request, env, pathname);
      }
      if (pathname.startsWith("/api/admin/login") || pathname.startsWith("/api/admin/logout") || pathname.startsWith("/api/admin/session")) {
        return await handleAuth(request, env, pathname);
      }
      if (pathname.startsWith("/api/")) return await handlePosts(request, env, pathname);
      throw new HttpError(404, "Not found.");
    } catch (error) {
      return errorResponse(error);
    }
  },
};
