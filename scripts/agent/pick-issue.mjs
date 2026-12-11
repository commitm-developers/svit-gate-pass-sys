#!/usr/bin/env node
// Usage: node scripts/agent/pick-issue.mjs [--epic E1-auth] [--issue 12] [--include-security]
// Prints JSON. Exit code 0 = issue found, 3 = nothing eligible.
import { loadContext } from "./gh-data.mjs";
import { selectIssue } from "./lib.mjs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const ctx = loadContext();
const result = selectIssue({
  ...ctx,
  epic: opt("--epic"),
  only: opt("--issue"),
  includeSecurity: args.includes("--include-security"),
});

console.log(JSON.stringify(result, null, 2));
process.exit(result.status === "FOUND" ? 0 : 3);
