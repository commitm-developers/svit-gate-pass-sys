import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { branchesFor, classifyAll, issueId, parseDeps, prsFor, selectIssue } from "./lib.mjs";

function makeIssue(overrides = {}) {
  const number = overrides.number ?? 1;
  const id = overrides.id ?? "GP-BE-02";
  return {
    number,
    title: overrides.title ?? `[${id}] Some title`,
    state: overrides.state ?? "OPEN",
    labels: (overrides.labels ?? []).map((name) => ({ name })),
    assignees: overrides.assignees ?? [],
    body: overrides.body ?? "",
    milestone: overrides.milestone ?? null,
    id,
  };
}

describe("issueId", () => {
  it("extracts and uppercases bracketed issue ids", () => {
    assert.equal(issueId("[GP-BE-02] Create pass API"), "GP-BE-02");
    assert.equal(issueId(" [qa-01] End to end test"), "QA-01");
    assert.equal(issueId("[SETUP-07] Upload service"), "SETUP-07");
  });

  it("returns null without a bracketed id", () => {
    assert.equal(issueId("GP-BE-02 without brackets"), null);
    assert.equal(issueId(""), null);
    assert.equal(issueId(undefined), null);
  });
});

describe("parseDeps", () => {
  it("extracts unique dependency ids from the Dependencies section only", () => {
    const body = [
      "# Title",
      "## Dependencies",
      "GP-BE-01, PROF-BE-01 and GP-BE-01 again",
      "",
      "## Notes",
      "SCAN-BE-01 is mentioned here but is not a dependency",
    ].join("\n");

    assert.deepEqual(parseDeps(body), ["GP-BE-01", "PROF-BE-01"]);
  });

  it("returns an empty list when there is no Dependencies section", () => {
    assert.deepEqual(parseDeps("## Scope\nNothing here"), []);
    assert.deepEqual(parseDeps(undefined), []);
  });
});

function buildContext() {
  const issues = [
    makeIssue({
      number: 1,
      id: "GP-BE-02",
      labels: ["P0"],
      milestone: { title: "Sprint 2 - Gate Pass" },
    }),
    makeIssue({
      number: 2,
      id: "SCAN-BE-01",
      labels: ["P0", "security-review"],
      body: "## Dependencies\nGP-BE-02",
    }),
    makeIssue({
      number: 3,
      id: "GP-BE-04",
      labels: ["P0"],
      body: "## Dependencies\nGP-BE-02",
    }),
    makeIssue({
      number: 4,
      id: "AUTH-BE-06",
      labels: ["P1"],
      body: "## Dependencies\nAUTH-BE-02",
    }),
    makeIssue({ number: 5, id: "PROF-BE-01", state: "CLOSED" }),
    makeIssue({
      number: 6,
      id: "PROF-BE-02",
      labels: ["agent-failed"],
      body: "## Dependencies\nPROF-BE-01",
    }),
    makeIssue({ number: 7, id: "AUTH-BE-04", labels: ["P0"] }),
    makeIssue({ number: 8, id: "GP-FE-04", labels: ["P0"] }),
    makeIssue({ number: 9, id: "PROF-BE-03", labels: ["P0"] }),
    makeIssue({
      number: 10,
      id: "AUTH-FE-01",
      labels: ["P0"],
      assignees: [{ login: "someone-else" }],
    }),
    makeIssue({
      number: 11,
      id: "GP-FE-01",
      labels: ["P0"],
      milestone: { title: "Sprint 2 - Gate Pass" },
      assignees: [{ login: "me" }],
    }),
  ];

  const prs = [
    {
      number: 20,
      title: "[GP-BE-04] List APIs",
      state: "OPEN",
      headRefName: "feature/gp-be-04-list",
      baseRefName: "develop",
      body: "Closes #3",
    },
    {
      number: 21,
      title: "[AUTH-BE-04] Admin seed and security accounts",
      state: "MERGED",
      headRefName: "feature/auth-be-04-admin",
      baseRefName: "develop",
      body: "Closes #7",
    },
    {
      number: 22,
      title: 'Revert "something"',
      state: "MERGED",
      headRefName: "revert-1-feature-gp-fe-04",
      baseRefName: "main",
      body: "Reverts #8",
    },
  ];

  const branches = ["origin/feature/prof-be-03-staff", "origin/develop", "origin/main"];
  return { issues, prs, branches, me: "me" };
}

describe("classifyAll", () => {
  it("classifies free, manual-only, in-review, blocked, held, merged, branch-only and claimed issues", () => {
    const rows = classifyAll(buildContext());
    const byId = new Map(rows.map((r) => [r.issue.id, r]));

    assert.equal(byId.get("GP-BE-02").state, "free");
    assert.equal(byId.get("SCAN-BE-01").state, "manual_only");
    assert.equal(byId.get("GP-BE-04").state, "in_review");
    assert.equal(byId.get("GP-BE-04").note, "PR #20");
    assert.equal(byId.get("AUTH-BE-06").state, "blocked");
    assert.equal(byId.get("AUTH-BE-06").note, "waiting for AUTH-BE-02");
    assert.equal(byId.get("PROF-BE-01").state, "done");
    assert.equal(byId.get("PROF-BE-02").state, "held");
    assert.equal(byId.get("AUTH-BE-04").state, "merged");
    assert.match(byId.get("AUTH-BE-04").note, /#21/);
    assert.equal(byId.get("GP-FE-04").state, "free");
    assert.equal(byId.get("PROF-BE-03").state, "branch_only");
    assert.equal(byId.get("AUTH-FE-01").state, "claimed");
    assert.equal(byId.get("GP-FE-01").state, "free");
  });

  it("allows security-review issues when includeSecurity is set (deps still apply)", () => {
    const rows = classifyAll({ ...buildContext(), includeSecurity: true });
    const scan = rows.find((r) => r.issue.id === "SCAN-BE-01");

    // GP-BE-02 is free (not merged) in this fixture, so still blocked.
    assert.equal(scan.state, "blocked");
    assert.match(scan.note, /GP-BE-02/);
  });

  it("treats a dependency as done when its issue is closed or its PR merged into develop", () => {
    const ctx = buildContext();
    ctx.issues = ctx.issues.map((issue) =>
      issue.id === "GP-BE-02" ? { ...issue, state: "CLOSED" } : issue,
    );

    const rows = classifyAll({ ...ctx, includeSecurity: true });
    const scan = rows.find((r) => r.issue.id === "SCAN-BE-01");
    assert.equal(scan.state, "free");
  });
});

describe("prsFor / branchesFor", () => {
  it("excludes revert PRs and matches closes references", () => {
    const { issues, prs } = buildContext();
    const gpfe04 = issues.find((i) => i.id === "GP-FE-04");

    // PR #22 is a revert whose body mentions #8: must be excluded.
    assert.deepEqual(prsFor(gpfe04, prs), []);
  });

  it("matches branch tokens without partial-number false positives, excluding reverts", () => {
    const issue = { id: "GP-BE-02", number: 1 };
    const branches = [
      "origin/feature/gp-be-02-create-pass",
      "origin/revert-93-gp-be-02",
      "origin/feature/gp-be-020-other",
      "origin/feature/other-work",
    ];

    assert.deepEqual(branchesFor(issue, branches), ["origin/feature/gp-be-02-create-pass"]);
  });
});

describe("selectIssue", () => {
  it("picks free issues by priority, then sprint, then number", () => {
    const result = selectIssue(buildContext());

    assert.equal(result.status, "FOUND");
    // GP-BE-02 (#1) and GP-FE-01 (#11) are both free P0 in the same
    // sprint in this fixture; the lower issue number wins.
    assert.equal(result.issue.number, 1);
  });

  it("prefers an earlier sprint over a lower issue number", () => {
    const ctx = buildContext();
    ctx.issues = ctx.issues.map((issue) =>
      issue.id === "GP-BE-02"
        ? { ...issue, milestone: { title: "Sprint 3 - Scanner Flow" } }
        : issue,
    );

    const result = selectIssue(ctx);
    assert.equal(result.issue.id, "GP-FE-01");
  });

  it("filters by epic label and by --issue number", () => {
    const ctx = buildContext();

    const epicResult = selectIssue({ ...ctx, epic: "E2-profiles" });
    assert.equal(epicResult.status, "NONE");

    const onlyResult = selectIssue({ ...ctx, only: 11 });
    assert.equal(onlyResult.status, "FOUND");
    assert.equal(onlyResult.issue.number, 11);
  });

  it("reports NONE with blocked hints when nothing is eligible", () => {
    const ctx = buildContext();
    ctx.issues = ctx.issues.filter((i) => i.id === "AUTH-BE-06");

    const result = selectIssue(ctx);
    assert.equal(result.status, "NONE");
    assert.deepEqual(result.counts, { blocked: 1 });
    assert.match(result.blocked[0], /AUTH-BE-06/);
  });
});
