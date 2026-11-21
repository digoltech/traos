const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const generated = JSON.parse(
  fs.readFileSync(path.join(root, "src/i18n/jsx-translations.json"), "utf8"),
);
const dictionarySource = ts.createSourceFile(
  "dictionaries.ts",
  fs.readFileSync(path.join(root, "src/i18n/dictionaries.ts"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const curated = new Set();
function visitDictionary(node) {
  if (
    ts.isVariableDeclaration(node) &&
    node.name.getText(dictionarySource) === "translations"
  ) {
    let object = node.initializer;
    while (ts.isAsExpression(object) || ts.isSatisfiesExpression(object))
      object = object.expression;
    if (ts.isObjectLiteralExpression(object)) {
      for (const property of object.properties) {
        if (ts.isPropertyAssignment(property))
          curated.add(property.name.text);
      }
    }
  }
  ts.forEachChild(node, visitDictionary);
}
visitDictionary(dictionarySource);
const translated = new Set([
  ...Object.entries(generated)
    .filter(([, value]) => value.hi && value.gu)
    .map(([key]) => key),
  ...curated,
]);
const missing = new Map();
const broad = process.argv.includes("--broad");
const normalize = (value) => value.replace(/\s+/g, " ").trim();
const visibleAttributes = new Set([
  "aria-label", "title", "placeholder", "alt", "label", "description",
  "helperText", "tooltip", "emptyText", "loadingLabel", "caption",
  "heading", "subtitle", "hint", "message", "eyebrow",
]);
function add(value, file, node, source) {
  const key = normalize(value);
  if (
    !/[A-Za-z]{2}/.test(key) || translated.has(key) ||
    key.startsWith("/") ||
    /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(key) ||
    /^https?:\/\//.test(key)
  ) return;
  if (!missing.has(key)) missing.set(key, []);
  const at = node.getStart(source);
  const line = source.getLineAndCharacterOfPosition(at).line + 1;
  missing.get(key).push(`${path.relative(root, file)}:${line}`);
}
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name);
    return entry.isDirectory() ? files(name) : name.endsWith(".tsx") ? [name] : [];
  });
}
const marketingDataFiles = ["content.ts", "feature-stories.ts", "faqs.ts"].map(
  (name) => path.join(root, "src/features/marketing", name),
);
const otherDataFiles = [
  "src/ui/workspace-navigation.ts",
  "src/features/walkthrough/steps.ts",
  "src/lib/form-validation.ts",
  "src/lib/auth-diagnostics.ts",
  "src/lib/legal.ts",
  "src/features/management/dashboard-data.ts",
].map((name) => path.join(root, name));
const uiDataFiles = [...marketingDataFiles, ...otherDataFiles];
const sourceFiles = [
  ...files(path.join(root, "app")),
  ...files(path.join(root, "src")),
  ...uiDataFiles,
];
const workspaceOnly = process.argv.includes("--workspace");
const workspaceSourceRoots = [
  "app/(workspace)/",
  "src/App.tsx",
  "src/ui/",
  "src/features/auth/",
  "src/features/billing/",
  "src/features/booking/",
  "src/features/finance/",
  "src/features/management/",
  "src/features/transport/",
  "src/features/walkthrough/",
  "src/lib/form-validation.ts",
  "src/lib/auth-diagnostics.ts",
  "src/features/management/dashboard-data.ts",
].map((entry) => entry.replaceAll("/", path.sep));
const auditedFiles = workspaceOnly
  ? sourceFiles.filter((file) => {
      const relative = path.relative(root, file);
      return workspaceSourceRoots.some((entry) =>
        entry.endsWith(path.sep)
          ? relative.startsWith(entry)
          : relative === entry,
      );
    })
  : sourceFiles;
for (const file of auditedFiles) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  function visit(node) {
    if (broad && ts.isStringLiteral(node)) {
      const key = normalize(node.text);
      const parentText = node.parent.getText(source).slice(0, 100);
      if (
        /[A-Za-z]{3}.*\s+[A-Za-z]{3}/.test(key) &&
        ![/\//, /#/, /\b(?:px|rem)\b/, /var\(/, /\[[^\]]+\]/].some((pattern) => pattern.test(key)) &&
        !key.startsWith("(prefers-") &&
        !ts.isImportDeclaration(node.parent) &&
        !/^(?:className|class|style|href|src|id)=/.test(parentText) &&
        !/^[a-z0-9_-]+(?:\s+[a-z0-9_-]+)+$/.test(key)
      ) add(key, file, node, source);
    }
    if (uiDataFiles.includes(file) && ts.isStringLiteral(node)) {
      const property = ts.isPropertyAssignment(node.parent) ? node.parent.name.text : "";
      if (
        !["slug", "href", "path", "id"].includes(property) &&
        !ts.isImportDeclaration(node.parent) &&
        (node.text.includes(" ") || ts.isArrayLiteralExpression(node.parent))
      ) add(node.text, file, node, source);
    }
    if (
      file.endsWith("MarketingContentPage.tsx") &&
      ts.isVariableDeclaration(node) &&
      ["title", "intro"].includes(node.name.getText(source)) &&
      node.initializer && ts.isConditionalExpression(node.initializer)
    ) {
      for (const branch of [node.initializer.whenTrue, node.initializer.whenFalse])
        if (ts.isStringLiteral(branch)) add(branch.text, file, branch, source);
    }
    if (ts.isJsxText(node)) add(node.getText(source), file, node, source);
    if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent) && node.expression) {
      if (ts.isStringLiteral(node.expression))
        add(node.expression.text, file, node, source);
      if (ts.isConditionalExpression(node.expression)) {
        for (const branch of [node.expression.whenTrue, node.expression.whenFalse])
          if (ts.isStringLiteral(branch)) add(branch.text, file, branch, source);
      }
    }
    if (
      ts.isJsxAttribute(node) &&
      (visibleAttributes.has(node.name.text) ||
        (node.name.text === "text" && node.parent.parent.tagName?.getText(source) === "Translate") ||
        (node.name.text === "value" && node.parent.parent.tagName?.getText(source) === "LocalizedValue")) &&
      node.initializer
    ) {
      if (ts.isStringLiteral(node.initializer))
        add(node.initializer.text, file, node, source);
      if (
        ts.isJsxExpression(node.initializer) && node.initializer.expression &&
        ts.isStringLiteral(node.initializer.expression)
      ) add(node.initializer.expression.text, file, node, source);
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(source) === "t" &&
      node.arguments[0] && ts.isStringLiteral(node.arguments[0])
    ) add(node.arguments[0].text, file, node, source);
    if (
      ts.isCallExpression(node) &&
      /^set(?:Error|Notice|Message|Status|Hint|Success)$/.test(node.expression.getText(source)) &&
      node.arguments[0] && ts.isStringLiteral(node.arguments[0])
    ) add(node.arguments[0].text, file, node, source);
    if (
      ts.isPropertyAssignment(node) &&
      visibleAttributes.has(node.name.text) &&
      ts.isStringLiteral(node.initializer)
    ) add(node.initializer.text, file, node, source);
    ts.forEachChild(node, visit);
  }
  visit(source);
}
console.log(`Audited ${auditedFiles.length} source files${workspaceOnly ? " (workspace dashboard)" : ""}; translated keys: ${translated.size}; untranslated UI phrases: ${missing.size}`);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify([...missing.keys()]));
  process.exit(0);
}
for (const [key, places] of [...missing].sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`${key}\t${places.join(", ")}`);
}
if (process.argv.includes("--check") && missing.size) process.exitCode = 1;
