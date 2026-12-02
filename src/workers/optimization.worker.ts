import {
  compareOptimizationAlgorithms,
  runCuttingOptimization,
} from '../engines/cuttingOptimization';
import type { OptimizationInput } from '../types/domain';

export type WorkerRequest =
  | { type: 'optimize'; payload: OptimizationInput }
  | { type: 'compare'; payload: Omit<OptimizationInput, 'algorithm'> };

export type WorkerResponse =
  | { type: 'optimize-result'; payload: ReturnType<typeof runCuttingOptimization> }
  | { type: 'compare-result'; payload: ReturnType<typeof compareOptimizationAlgorithms> }
  | { type: 'error'; message: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  try {
    const msg = event.data;
    if (msg.type === 'optimize') {
      const result = runCuttingOptimization(msg.payload);
      const response: WorkerResponse = { type: 'optimize-result', payload: result };
      self.postMessage(response);
    } else if (msg.type === 'compare') {
      const results = compareOptimizationAlgorithms(msg.payload);
      const response: WorkerResponse = { type: 'compare-result', payload: results };
      self.postMessage(response);
    }
  } catch (err) {
    const response: WorkerResponse = {
      type: 'error',
      message: err instanceof Error ? err.message : 'Optimization worker failure.',
    };
    self.postMessage(response);
  }
};
