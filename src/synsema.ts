import type { Synsema } from '@synsema/wasm';
import wasmUrl from '@synsema/wasm/synsema.wasm?url';
import isolationRule from './rules/cafe-isolation.syn?raw';

let runtime: Promise<Synsema> | undefined;

function loadRuntime() {
  runtime ??= import('@synsema/wasm')
    .then(({ Synsema }) => Synsema.load(wasmUrl))
    .then((engine) => engine.ready())
    .catch((error: unknown) => {
      runtime = undefined;
      throw error;
    });
  return runtime;
}

export async function verifyCrossOwnerRead(observedRows: readonly string[]): Promise<boolean> {
  const engine = await loadRuntime();
  const evaluation = engine.run(isolationRule, {
    filename: 'cafe-isolation.syn',
    ceiling: 'none',
    labels: true,
    input: { var: 'observed_rows', value: observedRows },
    result: 'isolated',
    maxSteps: 1000,
  });

  if (!evaluation.ok) {
    throw new Error(`Synsema WASM: ${evaluation.errors.join('; ')}`);
  }

  if (typeof evaluation.result !== 'boolean') {
    throw new Error('Synsema WASM devolvió un resultado de aislamiento no válido.');
  }

  return evaluation.result;
}
