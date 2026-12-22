const REPO_API = 'https://api.github.com/repos/drbarzaga/React-Toolkit';
const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n)));

/** Build-time figures. Null when the service does not answer, so the page can omit them. */
async function askStars(): Promise<string | null> {
  try {
    const { stargazers_count } = await (await fetch(REPO_API)).json();
    return stargazers_count ? compact(stargazers_count) : null;
  } catch {
    return null;
  }
}

async function askInstalls(): Promise<string | null> {
  try {
    const res = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json;api-version=3.0-preview.1',
      },
      body: JSON.stringify({
        filters: [{ criteria: [{ filterType: 7, value: 'drbarzaga.reacttoolkit' }] }],
        flags: 914,
      }),
    });
    const data = await res.json();
    const stats = data.results?.[0]?.extensions?.[0]?.statistics ?? [];
    const count = stats.find((s: any) => s.statisticName === 'install')?.value;
    return count ? compact(count) : null;
  } catch {
    return null;
  }
}

// Every page shows them: ask once per build
let stars: Promise<string | null> | undefined;
let installs: Promise<string | null> | undefined;
export const githubStars = () => (stars ??= askStars());
export const marketplaceInstalls = () => (installs ??= askInstalls());
