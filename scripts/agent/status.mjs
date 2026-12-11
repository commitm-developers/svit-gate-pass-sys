#!/usr/bin/env node
// Usage: node scripts/agent/status.mjs [--epic E1-auth] [--include-security]
// Shows the real state of every issue, based on issues + PRs + branches.
import { loadContext } from "./gh-data.mjs";
import { classifyAll } from "./lib.mjs";

const args = process.argv.slice(2);
const epic = args.includes("--epic") ? args[args.indexOf("--epic") + 1] : undefined;

const ctx = loadContext();
let rows = classifyAll({ ...ctx, includeSecurity: args.includes("--include-security") });
if (epic) rows = rows.filter((r) => r.issue.labelNames.includes(epic));
rows.sort((a, b) => a.issue.number - b.issue.number);

const ICON = {
  done: "DONE      ", merged: "MERGED    ", in_review: "IN REVIEW ", merged_elsewhere: "CHECK!    ",
  branch_only: "WIP BRANCH", claimed: "CLAIMED   ", held: "HELD      ", manual_only: "MANUAL    ",
  blocked: "BLOCKED   ", free: "FREE      ",
};
for (const r of rows) {
  const title = r.issue.title.replace(/^\[[^\]]+\]\s*/, "").slice(0, 52);
  console.log(`#${String(r.issue.number).padEnd(4)} ${r.issue.id.padEnd(11)} ${ICON[r.state]} ${title}${r.note ? "  <- " + r.note : ""}`);
}
const counts = rows.reduce((a, r) => ({ ...a, [r.state]: (a[r.state] ?? 0) + 1 }), {});
console.log("\nSummary:", JSON.stringify(counts));
if (counts.merged) console.log("MERGED = PR is in develop but the issue is still open. Close those issues.");
if (counts.merged_elsewhere) console.log("CHECK! = PR merged somewhere other than develop. Look at it manually.");
