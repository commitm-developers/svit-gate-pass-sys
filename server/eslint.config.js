import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  { ignores: ["node_modules", "coverage", "dist"] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
      eqeqeq: "error",
      "prefer-const": "error",
    },
  },
  {
    files: ["tests/**/*.js", "seeds/**/*.js"],
    rules: { "no-console": "off" },
  },
  prettier,
];
