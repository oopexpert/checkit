import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { assignAssociate, fetchAssociateCandidates, fetchAssociates, revokeAssociate, type AssociateAssignment, type AssociateCandidates, type AssociateList } from '../../api/assignments';
import type { AssignmentResult } from './useAssignmentData';

interface AssociateDataState {
  list?: AssociateList;
  candidates: string[];
  loading: boolean;
  failed: boolean;
  candidatesFailed: boolean;
  notFound: boolean;
}

export interface AssociateAssignmentBackend {
  list(clientName: string): Promise<AssociateList>;
  candidates(clientName: string): Promise<AssociateCandidates>;
  assign(clientName: string, username: string): Promise<AssociateAssignment>;
  revoke(clientName: string, username: string): Promise<void>;
}

const apiBackend: AssociateAssignmentBackend = {
  list: fetchAssociates,
  candidates: fetchAssociateCandidates,
  assign: assignAssociate,
  revoke: revokeAssociate,
};

export function useAssociateAssignmentData(clientName: string, backend: AssociateAssignmentBackend = apiBackend) {
  const [state, setState] = useState<AssociateDataState>({ candidates: [], loading: true, failed: false, candidatesFailed: false, notFound: false });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, loading: true, failed: false, candidatesFailed: false, notFound: false }));
    void Promise.allSettled([backend.list(clientName), backend.candidates(clientName)]).then(([listResult, candidateResult]) => {
      if (!active) return;
      const missingClient = [listResult, candidateResult].some((result) => result.status === 'rejected'
        && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
      if (missingClient) {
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
  }, [backend, clientName, reloadKey]);

  const refresh = useCallback(async () => {
    const [listResult, candidateResult] = await Promise.allSettled([
      backend.list(clientName), backend.candidates(clientName),
    ]);
    const missingClient = [listResult, candidateResult].some((result) => result.status === 'rejected'
      && result.reason instanceof ApiError && result.reason.status === 404 && result.reason.code === 'CLIENT_NOT_FOUND');
    setState((current) => ({
      list: listResult.status === 'fulfilled' ? listResult.value : current.list,
      candidates: candidateResult.status === 'fulfilled'
        ? candidateResult.value.users.map(({ username }) => username) : current.candidates,
      loading: false,
      failed: listResult.status === 'rejected',
      candidatesFailed: candidateResult.status === 'rejected',
      notFound: missingClient,
    }));
  }, [backend, clientName]);

  const assign = useCallback(async (username: string): Promise<AssignmentResult> => {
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
      if (reason instanceof ApiError && reason.status === 422 && reason.code === 'USERNAME_UNKNOWN') {
        reload();
        return { kind: 'field-error', error: new ApiError(reason.status, reason.code,
          [{ field: 'username', code: 'USERNAME_UNKNOWN' }], reason.requestId) };
      }
      if (reason instanceof ApiError && reason.fieldErrors.some(({ field }) => field === 'username')) {
        if (['ASSOCIATE_VIA_MANAGER', 'ASSIGNMENT_ALREADY_EXISTS']
          .includes(reason.fieldErrors.find(({ field }) => field === 'username')?.code ?? '')) reload();
        return { kind: 'field-error', error: reason };
      }
      reload();
      return { kind: 'action-error', code };
    }
  }, [backend, clientName, reload]);

  const revoke = useCallback(async (username: string): Promise<AssignmentResult> => {
    try {
      await backend.revoke(clientName, username);
      reload();
      return { kind: 'success', username };
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR';
      if (reason instanceof ApiError && reason.status === 404 && code === 'CLIENT_NOT_FOUND') {
        setState((current) => ({ ...current, notFound: true }));
        return { kind: 'action-error', code };
      }
      if (reason instanceof ApiError && reason.status === 404 && code === 'ASSIGNMENT_NOT_FOUND') {
        await refresh();
        return { kind: 'action-error', code: 'ASSOCIATE_NOT_FOUND' };
      }
      if (reason instanceof ApiError && reason.status === 409 && code === 'ASSOCIATE_VIA_MANAGER') {
        await refresh();
        return { kind: 'action-error', code };
      }
      void refresh();
      return { kind: 'action-error', code };
    }
  }, [backend, clientName, refresh, reload]);

  return { ...state, reload, assign, revoke };
}
