import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadProfile, parseProfile } from "../../src/lib/github-projects.ts";
import { loadProjectRepositories } from "../../src/lib/project-repositories.ts";
import { buildProjectCatalog, mergeProjectAreas } from "../../src/lib/project-catalog.ts";
import { organizations, organizationsPrivate, projectCatalogFilename, projectDirectories, publicProjectsFilename } from "../../src/lib/project-directories.ts";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the project snapshot output directory.");

async function writeSnapshot(filename, snapshot)
{
  const pending = join(directory, `.${filename}.${process.pid}`);
  try {
    await writeFile(pending, JSON.stringify(snapshot) + "\n", { flag: "wx" });
    await rename(pending, join(directory, filename));
  } finally {
    await rm(pending, { force: true });
  }
}

const schema = 2;
const privateDirectories = Object.values(organizationsPrivate);
const businessDirectories = Object.values(organizations);
const privateOwners = new Set(privateDirectories.map(({ owner }) => owner));

async function refresh({ owner, filename, profileEnv })
{
  const localPath = process.env[profileEnv];
  const profile = localPath ? parseProfile(await readFile(localPath, "utf8"), owner) : await loadProfile(owner);
  const projects = mergeProjectAreas(await loadProjectRepositories(profile.projects, owner, privateOwners.has(owner), profile.featured));
  await writeSnapshot(filename, { schema, about: profile.about, projects });
  if (owner === projectDirectories.personal.owner) await writeSnapshot(publicProjectsFilename, projects);
  console.log(`Refreshed ${projects.length} project areas for ${owner}.`);
}

await mkdir(directory, { recursive: true });
const sources = [...privateDirectories, ...businessDirectories];
const results = await Promise.allSettled(sources.map(refresh));
for (const result of results) {
  if (result.status === "rejected") {
    console.error(result.reason);
    process.exitCode = 1;
  }
}

const profiles = new Map();
for (const source of sources) {
  try {
    const saved = JSON.parse(await readFile(join(directory, source.filename), "utf8"));
    if (saved.schema === schema) profiles.set(source.owner, saved.projects);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
if (profiles.size) {
  const catalog = buildProjectCatalog(privateDirectories.flatMap(({ owner }) => profiles.get(owner) ?? []));
  const listed = (directories) => directories.filter(({ owner }) => profiles.get(owner)?.length)
    .map(({ home, title, slug }) => ({ href: home, name: title, label: slug }));
  await writeSnapshot(projectCatalogFilename, {
    ...catalog,
    organizations: listed(privateDirectories.filter(({ owner }) => owner !== projectDirectories.personal.owner)),
    business: listed(businessDirectories),
  });
}
