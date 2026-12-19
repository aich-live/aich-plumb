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
