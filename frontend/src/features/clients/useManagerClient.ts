import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';

export type ManagerClientState = 'loading' | 'manager' | 'forbidden' | 'not-found' | 'failed';

export function useManagerClient(routeClientOverride?: string, membershipOverride?: ManagerClientState) {
  const { client: routeClient = '' } = useParams();
  const resolvedRouteClient = routeClientOverride ?? routeClient;
  const [membership, setMembership] = useState<ManagerClientState>('loading');
  const [canonicalClient, setCanonicalClient] = useState(routeClient);
  const [checkedRouteClient, setCheckedRouteClient] = useState('');

  useEffect(() => {
    if (membershipOverride) return;
    let active = true;
    setMembership('loading');
    setCanonicalClient(resolvedRouteClient);
    void fetchMyClient(resolvedRouteClient).then((result) => {
      if (!active) return;
      setCanonicalClient(result.name);
      setCheckedRouteClient(resolvedRouteClient);
      setMembership(result.role === 'MANAGER' ? 'manager' : 'forbidden');
    }).catch((error: unknown) => {
      if (!active) return;
      setCheckedRouteClient(resolvedRouteClient);
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setMembership('not-found');
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setMembership('forbidden');
      else setMembership('failed');
    });
    return () => { active = false; };
  }, [membershipOverride, resolvedRouteClient]);

  return { routeClient: resolvedRouteClient, canonicalClient: routeClientOverride ?? canonicalClient,
    membership: membershipOverride ?? (checkedRouteClient === resolvedRouteClient ? membership : 'loading') };
}
