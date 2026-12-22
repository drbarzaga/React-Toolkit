// Asks PR authors to star the repository. See .github/workflows/star-check.yml.
const EXEMPT_LABEL = "skip-star-check";
const TEAM = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

export async function check({ github, context, core }) {
  const pr = context.payload.pull_request;
  const { owner, repo } = context.repo;
  if (
    pr.user.type === "Bot" ||
    TEAM.has(pr.author_association) ||
    pr.labels.some((l) => l.name === EXEMPT_LABEL)
  ) {
    core.info("No star needed for this PR.");
    return;
  }
  const users = await github.paginate(github.rest.activity.listStargazersForRepo, { owner, repo, per_page: 100 });
  if (users.some((u) => u.login === pr.user.login)) {
    core.info(`Thanks for the star, ${pr.user.login}!`);
    return;
  }
  core.setFailed(
    `Thanks for contributing! Please star https://github.com/${owner}/${repo} to continue. This check runs again by itself as soon as you do.`,
  );
}

export async function recheck({ github, context, core }) {
  const login = context.payload.sender.login;
  const open = await github.paginate(github.rest.pulls.list, { ...context.repo, state: "open", per_page: 100 });
  for (const pr of open.filter((p) => p.user?.login === login)) {
    const { data } = await github.rest.actions.listWorkflowRuns({
      ...context.repo,
      workflow_id: "star-check.yml",
      event: "pull_request",
      head_sha: pr.head.sha,
      per_page: 1,
    });
    const run = data.workflow_runs[0];
    if (run?.conclusion !== "failure") continue;
    core.info(`Running the check of #${pr.number} again`);
    await github.rest.actions.reRunWorkflowFailedJobs({ ...context.repo, run_id: run.id });
  }
}
