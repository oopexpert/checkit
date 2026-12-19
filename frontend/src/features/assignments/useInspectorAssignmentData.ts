import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { assignInspector, fetchInspectorCandidates, fetchInspectors, revokeInspector, type InspectorList } from '../../api/assignments';
import type { AssignmentResult } from './useAssignmentData';

interface InspectorDataState {
  list?: InspectorList;
  candidates: string[];
  loading: boolean;
  failed: boolean;
  candidatesFailed: boolean;
  notFound: boolean;
  selectionError?: ApiError;
}
type CandidateEmptyState = 'no-associates' | 'all-assigned';

export interface InspectorAssignmentBackend {
  list(clientName: string): Promise<InspectorList>;
  candidates(clientName: string): ReturnType<typeof fetchInspectorCandidates>;
  assign(clientName: string, username: string): ReturnType<typeof assignInspector>;
  revoke(clientName: string, username: string): ReturnType<typeof revokeInspector>;
}

const apiBackend: InspectorAssignmentBackend = {
  list: fetchInspectors,
  candidates: fetchInspectorCandidates,
  assign: assignInspector,
  revoke: revokeInspector,
};

export function useInspectorAssignmentData(clientName: string, backend: InspectorAssignmentBackend = apiBackend) {
  const [state, setState] = useState<InspectorDataState>({ candidates: [], loading: true, failed: false, candidatesFailed: false, notFound: false });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, candidates: [], loading: true, failed: false, candidatesFailed: false, selectionError: undefined, notFound: false }));
    void Promise.allSettled([backend.list(clientName), backend.candidates(clientName)]).then(([listResult, candidateResult]) => {
      if (!active) return;
      const notFound = [listResult, candidateResult].some((result) => result.status === 'rejected'
        && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
      if (notFound) {
        setState((current) => ({ ...current, loading: false, failed: false, candidatesFailed: false, notFound: true }));
        return;
      }
      setState((current) => ({
        list: listResult.status === 'fulfilled' ? listResult.value : current.list,
        candidates: candidateResult.status === 'fulfilled' ? candidateResult.value.users.map(({ username }) => username) : [],
        loading: false,
        failed: listResult.status === 'rejected',
        candidatesFailed: candidateResult.status === 'rejected',
        selectionError: candidateResult.status === 'rejected' && candidateResult.reason instanceof ApiError
          ? candidateResult.reason : undefined,
        notFound: false,
      }));
    });
    return () => { active = false; };
  }, [backend, clientName, reloadKey]);

  const assign = useCallback(async (username: string): Promise<AssignmentResult> => {
    if (state.candidatesFailed) {
      const loadError = state.selectionError;
      return { kind: 'field-error', error: new ApiError(loadError?.status ?? 503,
        loadError?.code ?? 'USER_SELECTION_UNAVAILABLE', [{ field: 'username', code: 'USER_SELECTION_UNAVAILABLE' }], loadError?.requestId) };
    }
    try {
      await backend.assign(clientName, username);
      reload();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      if (reason instanceof ApiError && reason.status === 404 && code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
        return { kind: 'action-error', code };
      }
      if (reason instanceof ApiError) {
        if (reason.status === 409 && reason.code === 'INSPECTOR_VIA_MANAGER'
          && !reason.fieldErrors.some(({ field }) => field === 'username')) {
          return { kind: 'field-error', error: new ApiError(reason.status, reason.code,
            [{ field: 'username', code: 'INSPECTOR_VIA_MANAGER' }], reason.requestId) };
        }
        const fieldError = reason.fieldErrors.find(({ field }) => field === 'username');
        const usernameError = fieldError;
        if (usernameError) {
          if (['ASSOCIATE_REQUIRED', 'INSPECTOR_VIA_MANAGER', 'ASSIGNMENT_ALREADY_EXISTS'].includes(usernameError.code)) reload();
          return { kind: 'field-error', error: reason };
        }
      }
      reload();
      return { kind: 'action-error', code };
    }
  }, [backend, clientName, reload, state.candidatesFailed, state.selectionError]);

  const revoke = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await backend.revoke(clientName, username);
      reload();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      if (reason instanceof ApiError && reason.status === 404 && code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
      } else if (reason instanceof ApiError && reason.status === 404 && code === 'ASSIGNMENT_NOT_FOUND') {
        reload();
      }
      return { kind: 'action-error', code };
    }
  }, [backend, clientName, reload]);

  const candidateEmptyState: CandidateEmptyState | undefined = state.loading || state.failed || state.candidatesFailed || !state.list || state.candidates.length > 0
    ? undefined
    : state.list?.inspectors.some(({ role }) => role === 'INSPECTOR') ? 'all-assigned' : 'no-associates';

  return { ...state, candidateEmptyState, reload, assign, revoke };
}
