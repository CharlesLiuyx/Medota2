import type { StatExpression } from "@/domain/hero-stats-expression";
export * from "@/domain/hero-stats-expression";
export function expressionText(
  expression: StatExpression,
  label: (key: string) => string,
  substituted = false,
  root = true,
): string {
  if (expression.key && !root)
    return substituted
      ? String(expression.value ?? "—")
      : label(expression.key);
  if (!expression.operator)
    return !substituted && expression.label
      ? label(expression.label)
      : String(expression.value ?? "—");
  const parts = expression.inputs!.map((input) =>
    expressionText(input, label, substituted, false),
  );
  if (expression.operator === "round") return parts[0];
  if (expression.operator === "clamp")
    return `${label("限定范围")}(${parts.join(", ")})`;
  return `(${parts.join(` ${expression.operator} `)})`;
}

/** Omit neutral modifiers in the short view only. Keep named inputs, missing
 * values, clamp bounds and the full evaluation tree available for inspection. */
export function currentExpressionText(
  expression: StatExpression,
  label: (key: string) => string,
  substituted = false,
): string {
  function render(node: StatExpression, parent = 0): string {
    if ((node !== expression && node.key) || !node.operator || !node.inputs) {
      const value = expressionText(
        node,
        label,
        substituted,
        node === expression,
      );
      return parent && value.startsWith("-") ? `(${value})` : value;
    }
    const { operator, inputs } = node;
    if (operator === "round") return render(inputs[0], parent);
    if (operator === "clamp")
      return `${label("限定范围")}(${inputs.map((input) => render(input)).join(", ")})`;
    const terms = inputs.filter((input, index) => {
      if (index === 0) return true;
      if (operator === "+") return input.value !== 0;
      if (operator === "×") return input.value !== 1 || !!input.key;
      return true;
    });
    if (terms.length === 1) return render(terms[0], parent);
    const precedence = operator === "+" || operator === "−" ? 1 : 2;
    const body = terms
      .map((term, i) =>
        render(
          term,
          i > 0 && (operator === "−" || operator === "÷")
            ? precedence + 1
            : precedence,
        ),
      )
      .join(` ${operator} `);
    return precedence < parent ? `(${body})` : body;
  }
  return render(expression);
}
