# Toronto Portfolio theme

This theme uses only local HTML templates and CSS. It has no frontend build step or external font, image, or JavaScript service.

## Home page

- The introduction and social URLs are editable in **Admin → Themes → Toronto Portfolio → Settings**. LinkedIn and Instagram start at their public homepages; replace those stubs with profile URLs. The U of T link points to the university website.
- The home page does not render the site header.
- Posts tagged with the language-specific slug `pinned` appear in the pinned section, newest first, up to three posts. Create a tag named **Pinned** and apply it to posts in the editor.
- All published posts appear below the pinned section, newest first, with numbered `?page=` pagination (10 per page).
- Featured images use the oCMS media library and local `/uploads/` paths. Posts without an image receive a CSS-only thumbnail placeholder.

See [`docs/toronto-portfolio.md`](../../../docs/toronto-portfolio.md) for setup and bootstrap admin instructions.
