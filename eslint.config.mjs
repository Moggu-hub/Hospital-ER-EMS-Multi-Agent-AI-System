import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import pluginSecurity from "eslint-plugin-security";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  pluginSecurity.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    // Isolated disk-write sink guarded strictly by branded SafeStoragePath containment in media-storage.ts.
    files: ["src/lib/storage/fs-sink.ts"],
    rules: {
      "security/detect-non-literal-fs-filename": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "doc-worker/**",
    "node_modules/**",
    "src/generated/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
