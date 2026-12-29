function organization(slug: string, owner: string, title: string, profileEnv: string, business = false)
{
  const home = `/organization/${slug}/`;
  return {
    slug, owner, title, profileEnv, home,
    filename: `organization-${slug}.json`,
    path: `${home}projects/`,
    back: `${home}#projects`,
    overviewBack: business ? "/#company" : "/projects/#organizations",
    overviewLabel: business ? "Business" : "Organizations",
  };
}

export const organizationsPrivate = {
  personal: {
    owner: "committed-sins", filename: "profile-committed-sins.json", path: "/projects/",
    home: "/projects/", back: "/projects/", title: "Projects",
    overviewBack: "/#projects", overviewLabel: "Home", profileEnv: "PROFILE_README_PATH",
  },
  xdmz: organization("xdmz-eu", "xdmz-eu", "xDMZ", "XDMZ_PROFILE_README_PATH"),
  limis: organization("limis-at", "limis-at", "LiMiS", "LIMIS_PROFILE_README_PATH"),
  staged: organization("staged", "staged-at", "StaGeD", "STAGED_PROFILE_README_PATH"),
  stallinger: organization("stallinger-cx", "stallinger-cx", "Stallinger-cX", "STALLINGER_PROFILE_README_PATH"),
} as const;

export const organizations = {
  company: organization("aureka-systems", "aureka-systems", "Aureka Systems e.U.", "COMPANY_PROFILE_README_PATH", true),
} as const;

export const projectDirectories = { ...organizationsPrivate, ...organizations };

export const publicProjectsFilename = "projects.json";
export const projectCatalogFilename = "project-catalog.json";
export const websiteRepository = "https://github.com/committed-sins/committedsins.dev";
