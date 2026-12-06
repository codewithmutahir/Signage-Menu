import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  { ignores: ["legacy/**", "playwright-report/**", "test-results/**", "blob-report/**"] },
];

export default eslintConfig;
