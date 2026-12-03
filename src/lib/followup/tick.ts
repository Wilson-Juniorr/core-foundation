export type TickStage = readonly [name: string, run: () => Promise<unknown>];

/** Executa todas as etapas mesmo quando uma falha, preservando erros por nome. */
export async function runTickStages(stages: TickStage[]) {
  const results: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const [name, run] of stages) {
    try {
      results[name] = await run();
    } catch (error) {
      errors.push(name);
      results[name] = { error: `${name}_failed` };
      console.error(`${name}_failed`, error);
    }
  }
  return { results, errors };
}
