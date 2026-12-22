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

export interface Person {
  login: string;
  avatar: string;
}

/** Everyone with a commit, most active first. GitHub limits requests: then, those of the previous build. */
async function askPeople(): Promise<Person[]> {
  try {
    const res = await fetch(`${REPO_API}/contributors?per_page=100`);
    if (!res.ok) throw new Error(String(res.status));
    const people: any[] = await res.json();
    return people.filter((p) => p.type === 'User').map((p) => ({ login: p.login, avatar: p.avatar_url }));
  } catch {
    try {
      const res = await fetch('https://reacttoolkit.vercel.app/api/contributors.json');
      return res.ok ? await res.json() : [];
    } catch {
      return [];
    }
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
let people: Promise<Person[]> | undefined;
export const githubStars = () => (stars ??= askStars());
export const contributors = () => (people ??= askPeople());
export const marketplaceInstalls = () => (installs ??= askInstalls());
