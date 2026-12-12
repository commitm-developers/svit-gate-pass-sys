import { execFileSync } from "node:child_process";

const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw new Error(
        `Required command not found: ${cmd}. Install the GitHub CLI and run: gh auth login`,
      );
    }
    throw error;
  }
};

export function loadContext() {
  const me = run("gh", ["api", "user", "--jq", ".login"]).trim();
  const issues = JSON.parse(
    run("gh", [
      "issue",
      "list",
      "--state",
      "all",
      "--limit",
      "500",
      "--json",
      "number,title,state,labels,assignees,body,milestone",
    ]),
  );
  const prs = JSON.parse(
    run("gh", [
      "pr",
      "list",
      "--state",
      "all",
      "--limit",
      "500",
      "--json",
      "number,title,state,headRefName,baseRefName,body",
    ]),
  );
  run("git", ["fetch", "origin", "--prune"]);
  const branches = run("git", ["branch", "-r", "--format=%(refname:short)"])
    .split("\n")
    .map((b) => b.trim())
    .filter((b) => b && !b.endsWith("/HEAD") && !/^origin\/(main|develop)$/.test(b));
  return { me, issues, prs, branches };
}
