const byId = (id) => document.getElementById(id);

function dateLabel(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "long", day: "numeric",
  }).format(date);
}

function updateMeta(name, value, property = false) {
  const attribute = property ? "property" : "name";
  let element = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, name);
    document.head.append(element);
  }
  element.content = value;
}

function setArticleText(value) {
  const container = byId("article-body");
  container.replaceChildren();
  const text = String(value || "").trim();
  if (!text) return;
  for (const paragraph of text.split(/\n\s*\n/u)) {
    const node = document.createElement("p");
    node.textContent = paragraph;
    container.append(node);
  }
}

async function loadArticle() {
  const slug = new URLSearchParams(location.search).get("slug");
  if (!slug) {
    byId("article-error").hidden = false;
    return;
  }
  try {
    const response = await fetch(`/api/posts/${encodeURIComponent(slug)}`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Article not found");
    const post = await response.json();
    const title = `${post.title} | [Your Name]'s Website`;
    const description = post.subtitle || `An article by [Your Name].`;
    document.title = title;
    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = new URL(`/post/?slug=${encodeURIComponent(post.slug)}`, location.origin).href;
    byId("article-title").textContent = post.title;
    byId("article-subtitle").textContent = post.subtitle;
    byId("article-subtitle").hidden = !post.subtitle;
    byId("article-date").textContent = dateLabel(post.published_at);
    setArticleText(post.body);
    updateMeta("description", description);
    updateMeta("og:title", title, true);
    updateMeta("og:description", description, true);
    if (post.featured_image) {
      const image = document.createElement("img");
      image.src = post.featured_image;
      image.alt = "";
      image.fetchPriority = "high";
      byId("article-image").replaceChildren(image);
      byId("article-image").hidden = false;
      updateMeta("og:image", new URL(post.featured_image, location.origin).href, true);
    }
  } catch {
    byId("article-error").hidden = false;
    byId("article-title").textContent = "Article not found";
  }
}

loadArticle();
