import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { assignManager, fetchManagerCandidates, fetchManagers, revokeManager, type ManagerList } from '../../api/assignments';

type AssignmentDataState = {
  list?: ManagerList;
  candidates: string[];
  loading: boolean;
  failed: boolean;
  candidatesFailed: boolean;
  notFound: boolean;
};

export type AssignmentResult =
  | { kind: 'success'; username: string }
  | { kind: 'field-error'; error: ApiError }
  | { kind: 'action-error'; code: string };

export function useAssignmentData(clientName: string) {
  const [state, setState] = useState<AssignmentDataState>({ candidates: [], loading: true, failed: false, candidatesFailed: false, notFound: false });
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, failed: false, candidatesFailed: false, notFound: false }));
    void Promise.allSettled([fetchManagers(clientName), fetchManagerCandidates(clientName)]).then(([listResult, candidatesResult]) => {
      if (!active) return;
      const missing = [listResult, candidatesResult].some((result) => result.status === 'rejected'
        && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
      if (missing) {
        setState((current) => ({ ...current, loading: false, failed: false, candidatesFailed: false, notFound: true }));
        return;
      }
      setState((current) => ({
        list: listResult.status === 'fulfilled' ? listResult.value : current.list,
        candidates: candidatesResult.status === 'fulfilled' ? candidatesResult.value.users.map(({ username }) => username) : current.candidates,
        loading: false,
        failed: listResult.status === 'rejected',
        candidatesFailed: candidatesResult.status === 'rejected',
        notFound: false,
      }));
    });
    return () => { active = false; };
  }, [clientName, reloadKey]);

  const assign = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await assignManager(clientName, username);
      reload();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
        return { kind: 'action-error', code };
      }
      if (reason instanceof ApiError) {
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

  const refresh = useCallback(async () => {
    const [listResult, candidatesResult] = await Promise.allSettled([
      fetchManagers(clientName), fetchManagerCandidates(clientName),
    ]);
    const missingClient = [listResult, candidatesResult].some((result) => result.status === 'rejected'
      && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
    setState((current) => ({
      list: listResult.status === 'fulfilled' ? listResult.value : current.list,
      candidates: candidatesResult.status === 'fulfilled'
        ? candidatesResult.value.users.map(({ username: candidate }) => candidate) : current.candidates,
      loading: false,
      failed: listResult.status === 'rejected',
      candidatesFailed: candidatesResult.status === 'rejected',
      notFound: missingClient,
    }));
  }, [clientName]);

  const revoke = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await revokeManager(clientName, username);
      void refresh();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      void refresh();
      if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
      }
      return { kind: 'action-error', code };
    }
  }, [clientName, refresh]);

  return { ...state, reload, assign, revoke };
}
