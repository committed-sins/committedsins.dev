import { projectDirectories } from "./project-directories.ts";

type Link = { name: string; href?: string };
type AboutPart = { text: string; href?: string };
export type ProjectRow = {
  name: string;
  href?: string;
  repository: string;
  owner?: Link;
  description: string;
  details?: { text: string; href?: string }[];
  status: "Published" | "Preview" | "Development";
  release?: { name: string; href: string; publishedAt: string | null };
};
export type ProjectArea = { id: string; title: string; topic: string };
export type ProfileProject = ProjectArea & { groups: { rows: ProjectRow[] }[] };

export const markdownLink = /^\[([^\]]+)\]\((https?:\/\/[^\s()<>]+)\)$/;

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

export function parseProfile(readme: string, owner: string = projectDirectories.personal.owner)
{
  const content = readme.replace(/<!--[\s\S]*?-->/g, "");
  const about = parseAbout(sectionBody(content, "About"));
  const lines = sectionBody(content, "Project areas").split("\n");
  const header = lines.findIndex((line) => /^\s*\|\s*Topic\s*\|\s*Title\s*\|\s*Slug\s*\|\s*$/.test(line));
  if (header === -1) {
    if (lines.some((line) => line.trimStart().startsWith("|"))) {
      throw new Error(`Invalid Project areas table for ${owner}.`);
    }
    return { about, projects: [] };
  }
  if (!/^\|(?:\s*:?-+:?\s*\|){3}$/.test(lines[header + 1]?.trim() ?? "")) {
    throw new Error(`Invalid Project areas table separator for ${owner}.`);
  }

  const projects: ProjectArea[] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.trimStart().startsWith("|")) break;
    const row = line.trim().match(/^\|\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*\|\s*([^|]+?)\s*\|\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*\|$/);
    if (!row || !row[2].trim()) throw new Error(`Invalid project area for ${owner}: ${line}`);
    const [, topic, title, id] = row;
    projects.push({ id, title: title.trim(), topic });
  }
  return { about, projects };
}

export async function loadProfile(owner: string)
{
  const url = `https://raw.githubusercontent.com/${owner}/.github/HEAD/profile/README.md`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (response.status === 404) return { about: [], projects: [] };
  if (!response.ok) throw new Error(`Could not fetch the ${owner} profile (HTTP ${response.status}).`);
  return parseProfile(await response.text(), owner);
}
