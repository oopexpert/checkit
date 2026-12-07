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
}

export function useInspectorAssignmentData(clientName: string) {
  const [state, setState] = useState<InspectorDataState>({ candidates: [], loading: true, failed: false, candidatesFailed: false, notFound: false });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, failed: false, candidatesFailed: false, notFound: false }));
    void Promise.allSettled([fetchInspectors(clientName), fetchInspectorCandidates(clientName)]).then(([listResult, candidateResult]) => {
      if (!active) return;
      const notFound = [listResult, candidateResult].some((result) => result.status === 'rejected'
        && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
      if (notFound) {
        setState((current) => ({ ...current, loading: false, failed: false, candidatesFailed: false, notFound: true }));
        return;
      }
      setState((current) => ({
        list: listResult.status === 'fulfilled' ? listResult.value : current.list,
        candidates: candidateResult.status === 'fulfilled' ? candidateResult.value.users.map(({ username }) => username) : current.candidates,
        loading: false,
        failed: listResult.status === 'rejected',
        candidatesFailed: candidateResult.status === 'rejected',
        notFound: false,
      }));
    });
    return () => { active = false; };
  }, [clientName, reloadKey]);

  const assign = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await assignInspector(clientName, username);
      reload();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      if (reason instanceof ApiError && reason.status === 404 && code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
        return { kind: 'action-error', code };
      }
      if (reason instanceof ApiError) {
        if (reason.status === 503 && reason.code === 'USER_SELECTION_UNAVAILABLE') {
          return { kind: 'action-error', code };
        }
        const usernameError = reason.fieldErrors.find((field) => field.field === 'username');
        if (usernameError) {
          if (['ASSIGNMENT_ALREADY_EXISTS', 'USERNAME_UNKNOWN'].includes(usernameError.code)) reload();
          return { kind: 'field-error', error: reason };
        }
      }
      reload();
      return { kind: 'action-error', code };
    }
  }, [clientName, reload]);

  const revoke = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await revokeInspector(clientName, username);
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
  }, [clientName, reload]);

  return { ...state, reload, assign, revoke };
}
