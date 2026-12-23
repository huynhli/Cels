export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname === "/admin/import" || url.pathname.startsWith("/admin/import/")) {
    const authUrl = new URL("/api/admin/import-access", url);
    let check;
    try {
      check = await context.env.CMS_API.fetch(new Request(authUrl, {
        headers: { Cookie: context.request.headers.get("Cookie") || "" },
      }));
    } catch {
      return new Response("Unable to check administrator access.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    if (!check.ok) {
      return new Response("Administrator access required.", {
        status: check.status === 403 ? 403 : 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  }
  return context.next();
}
