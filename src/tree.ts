// A rooted network includes each physical pipe once.
// Postorder allows aggregation without applying diversity twice.
export interface Tree<T, F> {
  id: string;
  fixtures: readonly F[];
  children: readonly T[];
}

export function traverse<T extends Tree<T, unknown>, R>(
  root: T,
  evaluate: (node: T, children: R[], path: string[]) => R,
) {
  const seen = new Set<string>();
  function visit(node: T, parent: string[]): R {
    if (!node.id.trim() || seen.has(node.id)) throw new RangeError("Invalid or repeated pipe ID");
    seen.add(node.id);
    if (!node.fixtures.length && !node.children.length) throw new RangeError("Empty terminal pipe");
    const path = [...parent, node.id];
    return evaluate(node, node.children.map(child => visit(child, path)), path);
  }
  return visit(root, []);
}

interface Checked {
  pass: boolean | null;
  utilization: number;
  speedRatio: number;
}

/** Failures govern over unknowns, then passes. Ties use the larger capacity or velocity ratio. */
export function worst<R extends Checked>(rows: readonly R[]) {
  return rows.reduce((a, b) => {
    if (a.pass !== b.pass) return a.pass === false || b.pass === true ? a : b;
    return Math.max(a.utilization, a.speedRatio) >= Math.max(b.utilization, b.speedRatio) ? a : b;
  });
}
