const loginPanel = document.getElementById("login-panel");
const workspace = document.getElementById("workspace");
const loginForm = document.getElementById("login-form");
const postForm = document.getElementById("post-form");
const adminMessage = document.getElementById("admin-message");
const loginMessage = document.getElementById("login-message");
let currentPosts = [];

async function request(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The request couldn't be completed.");
  return data;
}

function showWorkspace(authenticated) {
  loginPanel.hidden = authenticated;
  workspace.hidden = !authenticated;
}

function statusLabel(post) {
  const parts = [post.status === "published" ? "Published" : "Draft"];
  if (post.pinned) parts.push("Pinned");
  return parts.join(" · ");
}

function renderList(posts) {
  currentPosts = posts;
  const list = document.getElementById("post-list");
  list.replaceChildren();
  for (const post of posts) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "admin-post-item";
    button.dataset.id = post.id;
    button.setAttribute("aria-current", post.id === postForm.elements.id.value ? "true" : "false");
    const title = document.createElement("strong");
    title.textContent = post.title;
    const meta = document.createElement("span");
    meta.textContent = statusLabel(post);
    button.append(title, meta);
    button.addEventListener("click", () => openPost(post.id));
    list.append(button);
  }
  document.getElementById("post-count").textContent = String(posts.length);
  document.getElementById("list-empty").hidden = posts.length > 0;
}

async function refreshPosts() {
  const data = await request("/api/admin/posts");
  renderList(data.posts || []);
}

function setImagePreview(url) {
  const preview = document.getElementById("image-preview");
  preview.replaceChildren();
  preview.hidden = !url;
  if (!url) return;
  const image = document.createElement("img");
  image.src = url;
  image.alt = "Thumbnail preview";
  preview.append(image);
}

function blankForm() {
  postForm.reset();
  postForm.elements.id.value = "";
  postForm.elements.status.value = "draft";
  document.getElementById("editor-title").textContent = "New article";
  document.getElementById("delete-post").hidden = true;
  setImagePreview("");
  renderList(currentPosts);
}

async function openPost(id) {
  adminMessage.textContent = "Loading article…";
  try {
    const post = await request(`/api/admin/posts/${encodeURIComponent(id)}`);
    postForm.elements.id.value = post.id;
    postForm.elements.title.value = post.title;
    postForm.elements.subtitle.value = post.subtitle || "";
    postForm.elements.slug.value = post.slug;
    postForm.elements.body.value = post.body || "";
    postForm.elements.status.value = post.status;
    postForm.elements.pinned.checked = Boolean(post.pinned);
    postForm.elements.featured_image.value = post.featured_image || "";
    postForm.elements.image.value = "";
    document.getElementById("editor-title").textContent = "Edit article";
    document.getElementById("delete-post").hidden = false;
    setImagePreview(post.featured_image || "");
    adminMessage.textContent = "";
    renderList(currentPosts);
  } catch (error) {
    adminMessage.textContent = error.message;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "Signing in…";
  const form = new FormData(loginForm);
  try {
    await request("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    loginForm.reset();
    loginMessage.textContent = "";
    showWorkspace(true);
    await refreshPosts();
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  adminMessage.textContent = "Saving…";
  const form = new FormData(postForm);
  let imageUrl = String(form.get("featured_image") || "");
  const image = postForm.elements.image.files[0];
  try {
    if (image) {
      const uploaded = await request("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": image.type },
        body: image,
      });
      imageUrl = uploaded.url;
    }
    const id = String(form.get("id") || "");
    const data = {
      title: form.get("title"),
      subtitle: form.get("subtitle"),
      slug: form.get("slug"),
      body: form.get("body"),
      status: form.get("status"),
      pinned: postForm.elements.pinned.checked,
      featured_image: imageUrl,
    };
    const saved = await request(id ? `/api/admin/posts/${encodeURIComponent(id)}` : "/api/admin/posts", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    postForm.elements.id.value = saved.id;
    postForm.elements.featured_image.value = saved.featured_image || "";
    postForm.elements.image.value = "";
    document.getElementById("editor-title").textContent = "Edit article";
    document.getElementById("delete-post").hidden = false;
    setImagePreview(saved.featured_image || "");
    await refreshPosts();
    adminMessage.textContent = "Article saved.";
  } catch (error) {
    adminMessage.textContent = error.message;
  }
});

document.getElementById("new-post").addEventListener("click", blankForm);
document.getElementById("logout").addEventListener("click", async () => {
  try { await request("/api/admin/logout", { method: "POST" }); } catch { /* The session can expire while signing out. */ }
  showWorkspace(false);
  blankForm();
});
document.getElementById("delete-post").addEventListener("click", async () => {
  const id = postForm.elements.id.value;
  if (!id || !window.confirm("Delete this article? This can't be undone.")) return;
  adminMessage.textContent = "Deleting…";
  try {
    await request(`/api/admin/posts/${encodeURIComponent(id)}`, { method: "DELETE" });
    blankForm();
    await refreshPosts();
    adminMessage.textContent = "Article deleted.";
  } catch (error) {
    adminMessage.textContent = error.message;
  }
});

async function start() {
  try {
    await request("/api/admin/session");
    showWorkspace(true);
    await refreshPosts();
    const imported = sessionStorage.getItem("portfolio-import-draft");
    if (imported) {
      const draft = JSON.parse(imported);
      sessionStorage.removeItem("portfolio-import-draft");
      blankForm();
      postForm.elements.title.value = draft.title;
      postForm.elements.body.value = draft.body;
      adminMessage.textContent = "Document imported. Review the article and save it as a draft.";
      postForm.elements.title.focus();
    }
  } catch {
    showWorkspace(false);
  }
}

start();
