import { sortProjectRows } from "./github-projects.ts";
import type { ProfileProject, ProjectRow } from "./github-projects.ts";

type Variant = { title: string; topic: string };
type Area = ProfileProject & { variants?: Variant[] };

function projectKey(row: ProjectRow)
{
  return row.repository ? row.repository.toLowerCase() : row.featuredId!;
}

export function mergeProjectAreas(areas: Area[])
{
  const bySlug = new Map<string, { area: Area; rows: Map<string, ProjectRow>; variants: Map<string, Variant> }>();
  for (const area of areas) {
    let entry = bySlug.get(area.id);
    if (!entry) {
      entry = { area, rows: new Map(), variants: new Map() };
      bySlug.set(area.id, entry);
    }
    for (const { title, topic } of area.variants ?? [area]) {
      entry.variants.set(JSON.stringify([title, topic]), { title, topic });
    }
    for (const row of area.groups.flatMap(({ rows }) => rows)) {
      entry.rows.set(projectKey(row), row);
    }
  }

  return [...bySlug.values()].map(({ area, rows, variants }) =>
  {
    const releases = sortProjectRows([...rows.values()]);
    const definitions = [...variants.values()];
    return {
      ...area,
      variants: definitions,
      labels: [...new Set(definitions.map(({ title }) => title))],
      conflict: definitions.length > 1,
      count: releases.length,
      status: [...new Set(releases.map(({ status }) => status))].join(" · "),
      groups: [{ rows: releases }],
    };
  });
}

export function buildProjectCatalog(areas: Area[])
{
  const grouped = mergeProjectAreas(areas);
  const rows = new Map<string, ProjectRow>();
  for (const area of grouped) {
    for (const row of area.groups.flatMap((group) => group.rows)) {
      rows.set(projectKey(row), row);
    }
  }
  return {
    areas: grouped,
    all: { groups: [{ rows: sortProjectRows([...rows.values()]) }] },
  };
}
