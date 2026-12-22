// Sets the "star-check" status on PRs. When somebody stars the repository, their
// open PRs turn green on their own.
const MARKER = "<!-- star-check -->";
const EXEMPT_LABEL = "skip-star-check";
const TEAM = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

export default async function run({ github, context }) {
  const repo = context.repo;
  const url = `https://github.com/${repo.owner}/${repo.repo}`;

  let prs;
  let hasStarred;
  if (context.eventName === "watch") {
    const login = context.payload.sender.login;
    const open = await github.paginate(github.rest.pulls.list, { ...repo, state: "open", per_page: 100 });
    prs = open.filter((pr) => pr.user.login === login);
    hasStarred = async () => true;
  } else {
    prs = [context.payload.pull_request];
    hasStarred = async (login) => {
      const users = await github.paginate(github.rest.activity.listStargazersForRepo, { ...repo, per_page: 100 });
      return users.some((u) => u.login === login);
    };
  }

  for (const pr of prs) {
    const exempt =
      pr.user.type === "Bot" ||
      TEAM.has(pr.author_association) ||
      pr.labels.some((l) => l.name === EXEMPT_LABEL);
    const ok = exempt || (await hasStarred(pr.user.login));

    await github.rest.repos.createCommitStatus({
      ...repo,
      sha: pr.head.sha,
      context: "star-check",
      state: ok ? "success" : "failure",
      description: ok ? "Thanks for your support!" : "Star the repository to continue",
      target_url: url,
    });

    const comments = await github.paginate(github.rest.issues.listComments, {
      ...repo,
      issue_number: pr.number,
      per_page: 100,
    });
    const previous = comments.find((c) => c.user?.type === "Bot" && c.body?.includes(MARKER));
    const body = ok
      ? `${MARKER}\n⭐ Thanks for the star, @${pr.user.login}! Your PR is ready for review.`
      : `${MARKER}\n👋 Thanks for contributing, @${pr.user.login}! We ask contributors to **[star the repository](${url})** ⭐ before we review a PR. It takes one click and helps other React developers find the project.\n\nThis check updates by itself as soon as you do.`;

    if (previous && previous.body !== body) {
      await github.rest.issues.updateComment({ ...repo, comment_id: previous.id, body });
    } else if (!previous && !ok) {
      await github.rest.issues.createComment({ ...repo, issue_number: pr.number, body });
    }
  }
}
