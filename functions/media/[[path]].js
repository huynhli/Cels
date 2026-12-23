export async function onRequest({ request, env }) {
  return env.CMS_API.fetch(request);
}
