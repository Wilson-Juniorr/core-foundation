import type { Flow } from "./types";

// The list endpoint already filters kind=classic; tolerate its projected contract,
// but never accept an explicitly different kind or infer a policy from a name.
export function activeClassicFlows<T extends Pick<Flow, "id" | "is_active"> & { kind?: string }>(
  flows: T[],
): T[] {
  return flows.filter(
    (flow) => flow.is_active && (flow.kind === undefined || flow.kind === "classic"),
  );
}

export function canStartClassicFlow(input: {
  selected: boolean;
  canContact: boolean;
  pending: boolean;
  protectedRun: boolean;
}): boolean {
  return input.selected && input.canContact && !input.pending && !input.protectedRun;
}
