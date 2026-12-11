// Pure helpers. No network calls here, so everything can be tested with mock data.

export const ID_RE = /\b[A-Z]{2,}(?:-[A-Z]{2,})?-\d{2}\b/g;
const HELD_LABELS = ["blocked", "needs-decision", "agent-skip", "agent-failed"];

export function issueId(title = "") {
  const m = title.match(/^\s*\[([A-Za-z]{2,}(?:-[A-Za-z]{2,})?-\d{2})\]/);
  return m ? m[1].toUpperCase() : null;
}

export function parseDeps(body = "") {
  const m = (body || "").match(/#{2,3}\s*Dependencies[^\n]*\n([\s\S]*?)(?=\n#{2,3}\s|$)/i);
  if (!m) return [];
  return [...new Set(m[1].toUpperCase().match(ID_RE) ?? [])];
}

const labelNames = (item) => (item.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
const tokenIn = (text, idLower) => new RegExp(`(?<![a-z0-9])${idLower}(?!\\d)`).test(text);

function isRevert(pr) {
  return /^revert/i.test(pr.headRefName ?? "") || /^revert\b/i.test(pr.title ?? "");
}

function prRefers(pr, issue) {
  const idl = issue.id.toLowerCase();
  if (tokenIn(`${pr.title ?? ""} ${pr.headRefName ?? ""}`.toLowerCase(), idl)) return true;
  const body = pr.body ?? "";
  const closes = new RegExp(`(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\\s*:?\\s*#${issue.number}(?!\\d)`, "i");
  const refs = new RegExp(`(?:refs?|issue id)\\s*:?\\s*\\**\\s*${issue.id}(?![A-Za-z0-9])`, "i");
  return closes.test(body) || refs.test(body);
}

export function prsFor(issue, prs) {
  return prs.filter((pr) => !isRevert(pr) && prRefers(pr, issue));
}

export function branchesFor(issue, branches) {
  const idl = issue.id.toLowerCase();
  return branches.filter((b) => !/(^|\/)revert-/.test(b) && tokenIn(b.toLowerCase(), idl));
}

const mergedIntoDevelop = (pr) => pr.state === "MERGED" && pr.baseRefName === "develop";

function prepare(rawIssues) {
  return rawIssues
    .map((i) => ({ ...i, id: issueId(i.title), labelNames: labelNames(i) }))
    .filter((i) => i.id);
}

export function classifyAll({ issues: rawIssues, prs, branches, me, includeSecurity = false }) {
  const issues = prepare(rawIssues);
  const byId = new Map(issues.map((i) => [i.id, i]));

  const depDone = (depId) => {
    const dep = byId.get(depId);
    if (!dep) return false;
    if (dep.state === "CLOSED") return true;
    return prsFor(dep, prs).some(mergedIntoDevelop);
  };

  return issues.map((issue) => {
    const mine = prsFor(issue, prs);
    const merged = mine.filter(mergedIntoDevelop);
    const open = mine.filter((p) => p.state === "OPEN");
    const mergedElsewhere = mine.filter((p) => p.state === "MERGED" && p.baseRefName !== "develop");
    const brs = branchesFor(issue, branches);
    const others = (issue.assignees ?? []).map((a) => a.login).filter((l) => l !== me);
    const held = issue.labelNames.filter((l) => HELD_LABELS.includes(l));
    const deps = parseDeps(issue.body);
    const unmet = deps.filter((d) => !depDone(d));

    let state = "free";
    let note = "";
    if (issue.state === "CLOSED") state = "done";
    else if (held.length) [state, note] = ["held", held.join(", ")];
    else if (merged.length) [state, note] = ["merged", `PR ${merged.map((p) => "#" + p.number).join(", ")} (close the issue)`];
    else if (open.length) [state, note] = ["in_review", `PR ${open.map((p) => "#" + p.number).join(", ")}`];
    else if (mergedElsewhere.length) [state, note] = ["merged_elsewhere", `PR ${mergedElsewhere.map((p) => "#" + p.number + "->" + p.baseRefName).join(", ")}`];
    else if (brs.length) [state, note] = ["branch_only", brs.join(", ")];
    else if (others.length) [state, note] = ["claimed", others.join(", ")];
    else if (issue.labelNames.includes("security-review") && !includeSecurity) state = "manual_only";
    else if (unmet.length) [state, note] = ["blocked", `waiting for ${unmet.join(", ")}`];

    return { issue, state, note, deps, unmet };
  });
}

const priorityOf = (labels) => (labels.includes("P0") ? 0 : labels.includes("P1") ? 1 : 2);
const sprintOf = (issue) => {
  const m = (issue.milestone?.title ?? "").match(/sprint\s*(\d+)/i);
  return m ? Number(m[1]) : 99;
};

export function selectIssue({ epic, only, ...ctx }) {
  let rows = classifyAll(ctx);
  if (epic) rows = rows.filter((r) => r.issue.labelNames.includes(epic));
  if (only) rows = rows.filter((r) => r.issue.number === Number(only));

  const free = rows
    .filter((r) => r.state === "free")
    .sort((a, b) =>
      priorityOf(a.issue.labelNames) - priorityOf(b.issue.labelNames) ||
      sprintOf(a.issue) - sprintOf(b.issue) ||
      a.issue.number - b.issue.number);

  const counts = rows.reduce((acc, r) => ({ ...acc, [r.state]: (acc[r.state] ?? 0) + 1 }), {});
  if (!free.length) {
    const blocked = rows.filter((r) => r.state === "blocked").slice(0, 5).map((r) => `${r.issue.id}: ${r.note}`);
    return { status: "NONE", counts, blocked };
  }
  const { issue } = free[0];
  return { status: "FOUND", counts, issue: { number: issue.number, id: issue.id, title: issue.title } };
}
