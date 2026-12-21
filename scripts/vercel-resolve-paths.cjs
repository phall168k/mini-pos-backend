// Vercel's Node.js runtime does not resolve TypeScript path aliases. Rewrite
// imports in its disposable build checkout before it traces the function.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = process.cwd();
const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
if (configFile.error) throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);
if (config.errors.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(config.errors, {
  getCurrentDirectory: () => root,
  getCanonicalFileName: (name) => name,
  getNewLine: () => '\n',
}));
const aliases = Object.keys(config.options.paths || {}).map((key) => key.replace(/\*$/, ''));

function visitFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const replacements = [];
  function visit(node) {
    let specifier;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      specifier = node.moduleSpecifier;
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      specifier = node.arguments[0];
    }
    if (specifier && ts.isStringLiteral(specifier) &&
      (specifier.text.startsWith('src/') || aliases.some((prefix) => specifier.text.startsWith(prefix)))) {
      const resolved = ts.resolveModuleName(specifier.text, file, config.options, ts.sys).resolvedModule;
      if (!resolved || resolved.isExternalLibraryImport) throw new Error(`Cannot resolve ${specifier.text} in ${file}`);
      let relative = path.relative(path.dirname(file), resolved.resolvedFileName).split(path.sep).join('/');
      relative = relative.replace(/(?:\.d)?\.[cm]?[jt]sx?$/, '');
      if (!relative.startsWith('.')) relative = `./${relative}`;
      replacements.push({ start: specifier.getStart(source) + 1, end: specifier.getEnd() - 1, value: relative });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  let result = text;
  for (const replacement of replacements.sort ( (a, b) => b.start - a.start)) {
    result = result.slice(0, replacement.start) + replacement.value + result.slice(replacement.end);
  }
  if (result !== text) fs.writeFileSync(file, result);
}

for (const file of config.fileNames) {
  if (file.startsWith(path.join(root, 'src') + path.sep) && /\.[cm]?tsx?$/.test(file)) visitFile(file);
}
