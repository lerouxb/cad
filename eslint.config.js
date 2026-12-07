import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { reactCompilerLint } from "./scripts/react-compiler-lint.mjs";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "coverage",
      "playwright-report",
      "test-results",
      "docs/mockups",
      "docs/showcase",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactCompilerLint,
  prettier,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // TypeScript already resolves identifiers; ESLint's no-undef does not know
      // about DOM/WebWorker globals or ambient types.
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["**/*.config.{ts,js}", "e2e/**"],
    rules: { "no-console": "off" },
  },
);
