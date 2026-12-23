/** catalog/peers.mjs, copied here by catalog/build-extension.mjs */
export function checkKit(
  items: { name: string; npm?: string; peers?: Record<string, string> }[],
  options?: { project?: Record<string, string>; latest?: string },
): { clashes: string[]; needs: string[] };
