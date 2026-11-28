import tseslint from "typescript-eslint";

/**
 * Math functions whose results ECMAScript does not require to be identical
 * across engines. The golf engine must use packages/engine/src/dmath instead.
 */
const NON_DETERMINISTIC_MATH = [
  "sin", "cos", "tan", "asin", "acos", "atan", "atan2",
  "sinh", "cosh", "tanh", "asinh", "acosh", "atanh",
  "exp", "expm1", "log", "log2", "log10", "log1p",
  "pow", "cbrt", "hypot",
];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/playwright-report/**", "**/test-results/**"] },
  ...tseslint.configs.recommended,
  {
    // Determinism and isolation rules for the simulation core.
    files: ["packages/engine/src/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        ...NON_DETERMINISTIC_MATH.map((property) => ({
          object: "Math",
          property,
          message: `Math.${property} is not bit-identical across browsers. Use dmath.${property}.`,
        })),
        { object: "Math", property: "random", message: "Use the seeded Rng. Math.random breaks determinism." },
        { object: "Date", property: "now", message: "The engine must not read the clock." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "BinaryExpression[operator='**']", message: "`**` is Math.pow in disguise. Use dmath.pow or multiply." },
        { selector: "AssignmentExpression[operator='**=']", message: "`**=` is Math.pow in disguise. Use dmath.pow or multiply." },
        { selector: "NewExpression[callee.name='Date']", message: "The engine must not read the clock." },
      ],
      "no-restricted-globals": [
        "error",
        ...["window", "document", "navigator", "performance", "requestAnimationFrame", "setTimeout", "setInterval", "fetch", "localStorage"].map(
          (name) => ({ name, message: "The engine is pure: no DOM, timers, storage or network." }),
        ),
      ],
      "no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^[^.]", message: "The engine has zero dependencies. Only relative imports are allowed." }] },
      ],
    },
  },
);
