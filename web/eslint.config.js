import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "src/api/schema.d.ts"] },
  ...tseslint.configs.recommended,
  hooks.configs.flat.recommended,
  { rules: { complexity: ["error", 8] } },
  {
    // A promise that nobody awaits hides a failure, as in a property test that never ran.
    files: ["src/**/*.{ts,tsx}", "e2e/**/*.ts", "playwright.config.ts"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          // The runner of node:test keeps track of the promise of a top-level test and reports its failure.
          allowForKnownSafeCalls: [{ from: "package", package: "node:test", name: ["test", "it"] }],
        },
      ],
    },
  },
);
