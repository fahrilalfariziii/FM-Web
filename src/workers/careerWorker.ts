/// <reference lib="webworker" />

import { advanceWeek } from '../engine/careerEngine';
import type { CareerState } from '../engine/types';
import type { AdvanceWeekResult } from '../engine/careerEngine';

export interface CareerWorkerRequest {
  requestId: string;
  career: CareerState;
}

export interface CareerWorkerResponse {
  requestId: string;
  ok: boolean;
  career?: CareerState;
  result?: AdvanceWeekResult;
  error?: string;
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

workerScope.onmessage = (event: MessageEvent<CareerWorkerRequest>) => {
  const { requestId, career } = event.data;
  try {
    const result = advanceWeek(career);
    const response: CareerWorkerResponse = {
      requestId,
      ok: true,
      career,
      result,
    };
    workerScope.postMessage(response);
  } catch (error) {
    const response: CareerWorkerResponse = {
      requestId,
      ok: false,
      error: error instanceof Error ? error.message : 'Worker gagal memproses karier.',
    };
    workerScope.postMessage(response);
  }
};
