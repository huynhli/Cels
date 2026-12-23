const byId = (id) => document.getElementById(id);
const pageFromUrl = () => {
  const value = Number.parseInt(new URLSearchParams(location.search).get("page") || "1", 10);
  return Number.isFinite(value) ? Math.max(1, value) : 1;
};

function dateLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "short", day: "numeric",
  }).format(date);
}

function makeCard(post) {
  const article = document.createElement("article");
  article.className = "post-card";

  const media = document.createElement("a");
  media.className = post.featured_image ? "post-card__media" : "post-card__media post-card__media--empty";
  media.href = `/post/?slug=${encodeURIComponent(post.slug)}`;
  media.setAttribute("aria-label", `Read ${post.title}`);
  if (post.featured_image) {
    const image = document.createElement("img");
    image.src = post.featured_image;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    media.append(image);
  } else {
    const placeholder = document.createElement("span");
    placeholder.textContent = "Article";
    media.append(placeholder);
  }

  const content = document.createElement("div");
  content.className = "post-card__body";
  const time = document.createElement("p");
  time.className = "post-card__date";
  time.textContent = dateLabel(post.published_at);
  const heading = document.createElement("h3");
  heading.className = "post-card__title";
  const titleLink = document.createElement("a");
  titleLink.href = media.href;
  titleLink.textContent = post.title;
  heading.append(titleLink);
  content.append(time, heading);
  if (post.subtitle) {
    const subtitle = document.createElement("p");
    subtitle.className = "post-card__excerpt";
    subtitle.textContent = post.subtitle;
    content.append(subtitle);
  }
  article.append(media, content);
  return article;
}

function makePagination(page, pages) {
  const nav = byId("pagination");
  nav.replaceChildren();
  nav.hidden = pages <= 1;
  if (pages <= 1) return;

  const addStep = (label, target, disabled = false) => {
    if (disabled) {
      const span = document.createElement("span");
      span.className = "pagination__step pagination__step--disabled";
      span.textContent = label;
      nav.append(span);
      return;
    }
    const link = document.createElement("a");
    link.className = "pagination__step";
    link.href = target === 1 ? "/#all-articles" : `/?page=${target}#all-articles`;
    link.textContent = label;
    nav.append(link);
  };
  addStep("← Newer", page - 1, page <= 1);

  const list = document.createElement("ol");
  list.className = "pagination__pages";
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const end = Math.min(pages, Math.max(5, page + 2));
  for (let current = start; current <= end; current += 1) {
    const item = document.createElement("li");
    if (current === page) {
      const currentPage = document.createElement("span");
      currentPage.setAttribute("aria-current", "page");
      currentPage.textContent = String(current);
      item.append(currentPage);
    } else {
      const link = document.createElement("a");
      link.href = current === 1 ? "/#all-articles" : `/?page=${current}#all-articles`;
      link.textContent = String(current);
      item.append(link);
    }
    list.append(item);
  }
  nav.append(list);
  addStep("Older →", page + 1, page >= pages);
}

async function loadPosts() {
  byId("year").textContent = String(new Date().getFullYear());
  try {
    const response = await fetch(`/api/posts?page=${pageFromUrl()}`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Request failed");
    const data = await response.json();
    const pinned = byId("pinned-posts");
    const all = byId("all-posts");
    pinned.replaceChildren(...data.pinned.map(makeCard));
    all.replaceChildren(...data.posts.map(makeCard));
    byId("pinned-empty").hidden = data.pinned.length > 0;
    byId("posts-empty").hidden = data.total > 0;
    byId("posts-error").hidden = true;
    byId("archive-count").textContent = data.total ? `${data.total} ${data.total === 1 ? "post" : "posts"}` : "";
    makePagination(data.page, data.pages);
  } catch {
    byId("posts-error").hidden = false;
  }
}

loadPosts();
