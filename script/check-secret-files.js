/* Check staged/tracked filenames without opening or echoing real env files. */
const { execFileSync } = require("node:child_process");
const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const templates = new Set([".env.example", ".dev.vars.example"]);
const forbidden = /(?:^|\.)env(?:\.|$)|^\.envrc(?:\.|$)|^\.dev\.vars(?:\.|$)/i;
if (paths.some(file => !templates.has(file) && forbidden.test(file.split("/").pop()))) {
  console.error("Tracked environment file detected. Remove it from Git, not from your machine.");
  process.exitCode = 1;
}
for (const file of paths.filter(path => templates.has(path))) {
  const example = execFileSync("git", ["show", ":" + file], { encoding: "utf8" });
  const sensitive = /(?:KEY|SECRET|TOKEN|PASSWORD|_PASS|(?:^|_)URI|(?:^|_)JWT)(?:_|$)/i;
  for (const line of example.split(/\r?\n/)) {
    const pair = /^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=\s*(.*?)\s*$/i.exec(line);
    if (pair && sensitive.test(pair[1]) && !["", '""', "''"].includes(pair[2])) {
      console.error("Credential fields in environment templates must be blank.");
      process.exitCode = 1;
      break;
    }
  }
}
if (!process.exitCode) console.log("Environment file checks passed.");
