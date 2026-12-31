import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const req = createRequire(path.join(root, "apps/web/package.json"));
const ts = req("typescript");
const problems = [];

function files(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(p);
  }
  return out;
}

const all = ["apps/web/src", "apps/api/src", "packages/shared/src", "apps/web/public/sw.js", "apps/web/tests", "scripts"]
  .flatMap((d) => {
    const p = path.join(root, d);
    return fs.existsSync(p) ? (fs.statSync(p).isDirectory() ? files(p) : [p]) : [];
  });

for (const file of all) {
  const rel = path.relative(root, file).replaceAll("\\", "/");
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const report = (node, message) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    problems.push(rel + ":" + (line + 1) + " " + message);
  };
  for (const d of source.parseDiagnostics ?? []) {
    problems.push(rel + " " + ts.flattenDiagnosticMessageText(d.messageText, " "));
  }
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.DebuggerStatement) report(node, "debugger statement");
    if (ts.isVariableDeclarationList(node) && !(node.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const))) {
      if (/.(ts|tsx)$/.test(file)) report(node, "use let or const instead of var");
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (op === ts.SyntaxKind.EqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsToken) {
        const isNull = (n) => n.kind === ts.SyntaxKind.NullKeyword;
        if (!isNull(node.left) && !isNull(node.right)) report(node, "use strict equality");
      }
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ["eval"].includes(node.expression.text)) {
      report(node, "eval is not allowed");
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const e = node.expression;
      if (rel.startsWith("apps/web/src/") && ts.isIdentifier(e.expression) && e.expression.text === "console" && e.name.text === "log") {
        report(node, "remove console.log");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Lint passed for " + all.length + " files.");

const tsc = req.resolve("typescript/bin/tsc");
let failed = false;
for (const project of ["packages/shared", "apps/api", "apps/web"]) {
  const result = spawnSync(process.execPath, [tsc, "--noEmit", "-p", path.join(root, project, "tsconfig.json")], {
    cwd: path.join(root, project),
    stdio: "inherit",
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
