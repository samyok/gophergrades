// Lets a test load the components: they are JSX without file extensions,
// which Node cannot load.
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// eslint-disable-next-line import/no-extraneous-dependencies
const ts = require("typescript");

const loadScript = Module._extensions[".js"];
const compile = (module, filename) => {
  if (filename.includes("node_modules")) {
    loadScript(module, filename);
    return;
  }
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      allowJs: true,
    },
  });
  module._compile(outputText, filename);
};
[".js", ".jsx", ".mjs"].forEach((extension) => {
  Module._extensions[extension] = compile;
});

export default require;
