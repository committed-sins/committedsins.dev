import { projectDirectories } from "./project-directories.ts";

type Link = { name: string; href?: string };
type AboutPart = { text: string; href?: string };
export type ProjectRow = ({
  repository: string;
  featuredId?: never;
} | {
  repository?: never;
  featuredId: string;
}) & {
  name: string;
  href?: string;
  owner?: Link;
  description: string;
  details?: { text: string; href?: string }[];
  status: "Published" | "Preview" | "Development";
  release?: { name: string; href: string; publishedAt: string | null };
};
export type ProjectArea = { id: string; title: string; topic: string };
export type ProfileProject = ProjectArea & { groups: { rows: ProjectRow[] }[] };
export type FeaturedProject = { area: string; name: string; description: string; href?: string };

export const markdownLink = /^\[([^\]]+)\]\((https?:\/\/[^\s()<>]+)\)$/;

export function publicUrl(value: string | undefined)
{
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

export function sectionBody(markdown: string, name: string)
{
  const lines = markdown.split(/\r?\n/);
  const headings: { index: number; text: string }[] = [];
  let fence = "";
  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = "";
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^ {0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
    if (heading) headings.push({ index, text: heading[1] });
  }
  const position = headings.findIndex(({ text }) => text.toLowerCase() === name.toLowerCase());
  if (position === -1) return "";
  const { index } = headings[position];
  return lines.slice(index + 1, headings[position + 1]?.index).join("\n").trim();
}

function parseAbout(content: string): AboutPart[][]
{
  if (!content) return [];
  return content.split(/\n(?:[ \t]*\n)+/).map((paragraph) =>
  {
    const value = paragraph.replace(/\s+/g, " ");
    const parts: AboutPart[] = [];
    let offset = 0;
    for (const match of value.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s()<>]+)\)/g)) {
      if (match.index > offset) parts.push({ text: value.slice(offset, match.index) });
      parts.push({ text: match[1], href: match[2] });
      offset = match.index + match[0].length;
    }
    if (offset < value.length) parts.push({ text: value.slice(offset) });
    return parts;
  });
}

export function sortProjectRows(rows: ProjectRow[])
{
  const order = ["Published", "Preview", "Development"];
  return rows.sort((a, b) =>
  {
    const status = order.indexOf(a.status) - order.indexOf(b.status);
    if (status) return status;
    const date = a.status === "Development" ? 0
      : (b.release?.publishedAt ?? "").localeCompare(a.release?.publishedAt ?? "");
    return date || a.name.localeCompare(b.name, "en");
  });
}

function profileTable(content: string, section: string, columns: string[], owner: string)
{
  const lines = sectionBody(content, section).split("\n");
  const header = lines.findIndex((line) => line.trimStart().startsWith("|"));
  if (header === -1) return [];
  const cells = (line: string) => line.trim().split("|").map((cell) => cell.trim());
  const hasColumns = (row: string[]) => row.length === columns.length + 2 && !row[0] && !row.at(-1);
  const headings = cells(lines[header]);
  const separator = cells(lines[header + 1] ?? "");
  if (!hasColumns(headings) || !columns.every((column, index) => headings[index + 1] === column)
    || !hasColumns(separator) || !separator.slice(1, -1).every((cell) => /^:?-+:?$/.test(cell))) {
    throw new Error(`Invalid ${section} table for ${owner}.`);
  }

  const rows: string[][] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.trimStart().startsWith("|")) break;
    const row = cells(line);
    if (!hasColumns(row)) throw new Error(`Invalid ${section} row for ${owner}: ${line}`);
    rows.push(row.slice(1, -1));
  }
  return rows;
}

export function parseProfile(readme: string, owner: string = projectDirectories.personal.owner)
{
  const content = readme.replace(/<!--[\s\S]*?-->/g, "");
  const about = parseAbout(sectionBody(content, "About"));
  const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const projects = profileTable(content, "Project areas", ["Topic", "Title", "Slug"], owner).map(([topic, title, id]) =>
  {
    if (!slug.test(topic) || !slug.test(id) || !title) throw new Error(`Invalid project area ${id} for ${owner}.`);
    return { id, title, topic };
  });
  const areas = new Set(projects.map(({ id }) => id));
  const featured = profileTable(content, "Featured projects", ["Area slug", "Title", "Summary", "URL"], owner).map(([area, name, description, url]) =>
  {
    const href = url && url !== "-" ? publicUrl(url.match(markdownLink)?.[2] ?? url) : undefined;
    if (!areas.has(area) || !name || !description || (url && url !== "-" && !href)) {
      throw new Error(`Invalid featured project ${name} in ${area} for ${owner}.`);
    }
    return { area, name, description, href };
  });
  return { about, projects, featured };
}

export async function loadProfile(owner: string)
{
  const url = `https://raw.githubusercontent.com/${owner}/.github/HEAD/profile/README.md`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (response.status === 404) return { about: [], projects: [], featured: [] };
  if (!response.ok) throw new Error(`Could not fetch the ${owner} profile (HTTP ${response.status}).`);
  return parseProfile(await response.text(), owner);
}
