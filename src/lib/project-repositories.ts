import { markdownLink, publicUrl, sectionBody, sortProjectRows } from "./github-projects.ts";
import type { FeaturedProject, ProfileProject, ProjectArea, ProjectRow } from "./github-projects.ts";
import { websiteRepository } from "./project-directories.ts";

type Repository = {
  name: string;
  full_name: string;
  html_url: string;
  default_branch: string;
  topics: string[];
  private: boolean;
};
type Release = {
  tag_name: string;
  html_url: string;
  published_at: string | null;
  draft: boolean;
  prerelease: boolean;
};
type CommunityPlugin = { name: string; repo: string };

const githubApi = "https://api.github.com";
const directoryUrl = "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-plugins.json";

async function fetchResource(url: string)
{
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok && response.status !== 404) throw new Error(`HTTP ${response.status} for ${url}`);
  return response;
}

async function fetchList<T>(url: string): Promise<T[]>
{
  const response = await fetchResource(url);
  if (response.status === 404) throw new Error(`HTTP 404 for ${url}`);
  const items = await response.json();
  if (!Array.isArray(items)) throw new Error(`Expected a list from ${url}`);
  return items;
}

async function listRepositories(owner: string)
{
  const repositories: Repository[] = [];
  for (let page = 1; ; page++) {
    const batch = await fetchList<Repository>(`${githubApi}/orgs/${owner}/repos?type=public&per_page=100&page=${page}`);
    repositories.push(...batch.filter((repo) => !repo.private));
    if (batch.length < 100) return repositories;
  }
}

async function readOwner(owner: string)
{
  const response = await fetchResource(`${githubApi}/orgs/${owner}`);
  if (response.status === 404) return { name: owner };
  const profile: { name?: string; blog?: string } = await response.json();
  return { name: profile.name?.trim() || owner, href: publicUrl(profile.blog) };
}

function repositoryFileUrl(repo: Repository, filename: string)
{
  const branch = repo.default_branch.split("/").map(encodeURIComponent).join("/");
  return `https://raw.githubusercontent.com/${repo.full_name}/refs/heads/${branch}/${filename}`;
}

export function readProjectMetadata(markdown: string)
{
  const source = markdown.replace(/<!--[\s\S]*?-->/g, "");
  const firstParagraph = (text: string) => text.split(/\n[ \t]*\n/, 1)[0].replace(/\s+/g, " ");
  const summary = firstParagraph(sectionBody(source, "Summary"));
  const line = sectionBody(source, "URL").split("\n", 1)[0].trim();
  const href = publicUrl(line.match(markdownLink)?.[2] ?? line.match(/^<([^<>]+)>$/)?.[1] ?? line);
  const details = sectionBody(source, "Project details").split(/\n(?:[ \t]*\n)+/).filter(Boolean).map((paragraph) =>
  {
    const text = paragraph.replace(/\s+/g, " ").trim();
    const link = text.match(markdownLink);
    return link ? { text: link[1], href: publicUrl(link[2]) } : { text };
  });
  return { title: source.match(/^#\s+([^\r\n]+)$/m)?.[1].trim(), summary, href, details };
}

async function readProjectReadme(repo: Repository)
{
  const response = await fetchResource(repositoryFileUrl(repo, "README.md"));
  return readProjectMetadata(response.ok ? await response.text() : "");
}

async function readPluginManifestName(repo: Repository)
{
  const response = await fetchResource(repositoryFileUrl(repo, "manifest.json"));
  if (!response.ok) return undefined;
  try {
    const manifest = await response.json();
    return typeof manifest?.name === "string" ? manifest.name.trim() || undefined : undefined;
  } catch {
    return undefined;
  }
}

async function readLatestRelease(repo: Repository)
{
  const pageSize = repo.html_url === websiteRepository ? 100 : 1;
  for (let page = 1; ; page++) {
    const url = `${githubApi}/repos/${repo.full_name}/releases?per_page=${pageSize}&page=${page}`;
    const releases = await fetchList<Release>(url);
    const release = releases.find(({ draft, tag_name }) =>
      !draft && !(repo.html_url === websiteRepository && /^blossom-[a-f0-9]{40}$/i.test(tag_name)));
    if (release || releases.length < pageSize) return release;
  }
}

export async function loadProjectRepositories(
  areas: ProjectArea[], owner: string, showOwner: boolean, featured: FeaturedProject[] = [],
): Promise<ProfileProject[]>
{
  if (!areas.length) return [];
  const topics = new Set(areas.map(({ topic }) => topic));
  const repositories = (await listRepositories(owner)).filter((repo) => repo.topics?.some((topic) => topics.has(topic)));
  if (!repositories.length && !featured.length) return [];

  const [ownerLink, directory] = await Promise.all([
    showOwner ? readOwner(owner) : undefined,
    repositories.some((repo) => repo.topics.includes("obsidian-plugin")) ? fetchList<CommunityPlugin>(directoryUrl) : [],
  ]);
  const listedByRepo = new Map(directory.map((plugin) => [plugin.repo.toLowerCase(), plugin]));
  const entries = new Map<string, ProjectRow>();
  for (let start = 0; start < repositories.length; start += 4) {
    await Promise.all(repositories.slice(start, start + 4).map(async (repo) =>
    {
      const isPlugin = repo.topics.includes("obsidian-plugin");
      const plugin = listedByRepo.get(repo.full_name.toLowerCase());
      const [release, readme, manifestName] = await Promise.all([
        readLatestRelease(repo),
        readProjectReadme(repo),
        isPlugin && !plugin ? readPluginManifestName(repo) : undefined,
      ]);
      const published = isPlugin ? Boolean(plugin) : Boolean(
        (release && !release.prerelease) || (repo.topics.includes("website") && readme.href),
      );
      entries.set(repo.html_url, {
        name: plugin?.name ?? manifestName ?? readme.title ?? repo.name.replace(/^obsidian-plugin-/, ""),
        href: published ? readme.href : undefined,
        repository: repo.html_url,
        owner: ownerLink,
        description: readme.summary || "<none>",
        details: readme.details,
        status: published ? "Published" : release ? "Preview" : "Development",
        release: release ? { name: release.tag_name, href: release.html_url, publishedAt: release.published_at } : undefined,
      });
    }));
  }

  return areas.flatMap((area) =>
  {
    const rows = repositories.filter((repo) => repo.topics.includes(area.topic)).map((repo) => entries.get(repo.html_url)!);
    for (const project of featured.filter((project) => project.area === area.id)) {
      rows.push({
        featuredId: `${owner}:${project.name.toLowerCase()}`,
        name: project.name,
        href: project.href,
        owner: ownerLink,
        description: project.description,
        status: "Development",
      });
    }
    return rows.length ? [{ ...area, groups: [{ rows: sortProjectRows(rows) }] }] : [];
  });
}
