import reactHooks from "eslint-plugin-react-hooks";

const analysisBySource = new WeakMap();

function analysisFor(source) {
  let analysis = analysisBySource.get(source);
  if (!analysis) {
    const failures = [];
    analysis = {
      failures,
      logger: {
        logEvent(_filename, event) {
          if (event.kind === "PipelineError") failures.push(event);
        },
      },
    };
    analysisBySource.set(source, analysis);
  }
  return analysis;
}

// Supply the same logger to each compiler rule so upstream's per-file analysis
// cache is still shared. ESLint rule options in flat config must be serializable.
const recommended = reactHooks.configs.flat.recommended;
const rules = { ...reactHooks.rules };
for (const id of Object.keys(recommended.rules)) {
  const name = id.slice("react-hooks/".length);
  if (name === "exhaustive-deps" || name === "rules-of-hooks" || rules[name].meta.deprecated)
    continue;
  const upstream = rules[name];
  rules[name] = {
    ...upstream,
    create(context) {
      const options = { ...context.options[0], logger: analysisFor(context.sourceCode).logger };
      const withLogger = Object.create(context, { options: { value: [options] } });
      return upstream.create(withLogger);
    },
  };
}

rules["pipeline-error"] = {
  meta: { type: "problem", schema: [] },
  create(context) {
    return {
      "Program:exit"(node) {
        for (const event of analysisFor(context.sourceCode).failures) {
          context.report({
            loc: event.fnLoc?.start && event.fnLoc?.end ? event.fnLoc : node.loc,
            message: `React Compiler could not finish linting this function. ${event.data.split("\n")[0]}`,
          });
        }
      },
    };
  },
};

export const reactCompilerLint = {
  plugins: { "react-hooks": { meta: { ...reactHooks.meta, name: "cad-react-hooks" }, rules } },
  rules: { ...recommended.rules, "react-hooks/pipeline-error": "error" },
};
