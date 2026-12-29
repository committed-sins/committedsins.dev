# Committed Sins

The personal website of Michael J. Stallinger. Built with Astro and Markdown.

## URL

https://committedsins.dev/

## Run locally

Use Node.js 24 or later and pnpm. For a full preview of the project directory, also install Caddy 2.11.4.

```sh
pnpm install
pnpm dev
```

`pnpm dev` serves the Astro layout and editorial pages. The project directory is rendered by Caddy. To preview it with the same configuration as Blossom, run these commands from the repository root in PowerShell:

```powershell
pnpm build
$env:COMMITTEDSINS_HTTP_ADDRESS = 'http://127.0.0.1:4323'
$env:COMMITTEDSINS_SITE_ROOT = (Resolve-Path dist).Path
$env:COMMITTEDSINS_STATE_ROOT = Join-Path $PWD '.blossom'
node deploy/blossom/refresh-projects.mjs (Join-Path $env:COMMITTEDSINS_STATE_ROOT 'data')
caddy run --config deploy/blossom/Caddyfile --adapter caddyfile
```

Open `http://127.0.0.1:4323/`. Re-run the snapshot command to pick up GitHub changes. Set `PROFILE_README_PATH`, `COMPANY_PROFILE_README_PATH`, `XDMZ_PROFILE_README_PATH`, `LIMIS_PROFILE_README_PATH`, `STAGED_PROFILE_README_PATH`, or `STALLINGER_PROFILE_README_PATH` before that command to use a local copy of the corresponding profile README.

## Add content

- For an article, copy `templates/article.md` into `src/content/writing/`, name the file with its URL slug, and fill out the frontmatter and body. Update the date and set `draft: false` when the article is ready. Drafts appear in the dev server and stay out of the production build. Keep private drafts outside this public repo.
- Optional editorial introductions in `src/content/projects/` appear on the corresponding project area pages. Match the filename to the area's slug. Organization introductions come from the `About` section of the corresponding GitHub profile README.

`pnpm build` generates the site layout in `dist/`. The build reads local content and assets. Caddy renders the project directory at request time.

Push signed source commits to `main`; the **Check** workflow builds the site and validates the Caddyfile. Merging to `main` does not deploy. Publishing a GitHub release does: the **Release** workflow builds the site with the release tag in the footer, linked to the release, and Blossom picks it up within about a minute. Local builds show no version; set `SITE_VERSION` to preview one. See the [Blossom deployment notes](deploy/blossom/README.md) for setup and troubleshooting.

## Update the project directory

The `organizationsPrivate` and `organizations` lists in `src/lib/project-directories.ts` define which GitHub organizations are read. The first group contributes to Projects, and the second appears under Business.

Each organization's `.github/profile/README.md` declares its own topics in a **Project areas** table with columns `Topic | Title | Slug`. Only that organization's public repositories with a matching topic are included. Empty areas and organizations are omitted from the corresponding lists.

For a project without a public repository, add a **Featured projects** table with columns `Area slug | Title | Summary | URL`. The area slug must occur in **Project areas**. Use `-` in the URL column if there is no public project page. Featured entries use the public information in this table and appear without a GitHub link or a release version.

The homepage and `/projects/` combine private project areas by slug. Distinct topic or title definitions sharing a slug appear with `(!)` and point to the same `/projects/<slug>/` page. The flat view lists each repository once. Organization overviews are at `/organization/<organization-slug>/`, with their own area pages under `projects/<area-slug>/`. Keep the slug when changing an area's topic or title.

In each profile README, a Markdown heading named `About` at any depth introduces the overview copy. Use paragraphs and HTTPS Markdown links before the next heading. The Committed Sins profile also supplies the introduction above Projects on the homepage. An empty About section leaves the introduction blank.

On each matching repository's default branch, use these sections in `README.md`:

- `## Summary` followed by a short paragraph supplies the description. A missing or empty section renders as `<none>`.
- `## URL` followed by an HTTP(S) URL or a single Markdown link supplies the official destination. The title links there for Published projects with a URL.
- `## Project details` optionally supplies additional paragraphs and standalone HTTP(S) links.

The organization label on a personal project uses the public GitHub organization's website field as its link destination. With an empty website field the label is plain text. Release versions and their links come from GitHub Releases. An Obsidian Community listing marks a plugin as **Published**. Other repositories are **Published** if their latest release is stable or their `website` topic is paired with a README URL. Other releases give **Preview** status, and remaining repositories are **Development**. Internal Blossom releases are excluded.

The [Aureka Systems GitHub profile README](https://github.com/aureka-systems/.github/blob/main/profile/README.md) uses the same format for its directory under Business.

The Blossom timer updates the organization snapshots and the shared catalog hourly. Caddy reads those snapshots when serving the pages. If an organization refresh fails, the catalog uses that organization's last successful snapshot. The shared catalog orders Published, Preview, and Development in that order, with newer release dates first within Published and Preview and alphabetical order for Development.
