import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';

export type ManagerClientState = 'loading' | 'manager' | 'forbidden' | 'not-found' | 'failed';

export function useManagerClient() {
  const { client: routeClient = '' } = useParams();
  const [membership, setMembership] = useState<ManagerClientState>('loading');
  const [canonicalClient, setCanonicalClient] = useState(routeClient);
  const [checkedRouteClient, setCheckedRouteClient] = useState('');

  useEffect(() => {
    let active = true;
    setMembership('loading');
    setCanonicalClient(routeClient);
    void fetchMyClient(routeClient).then((result) => {
      if (!active) return;
      setCanonicalClient(result.name);
      setCheckedRouteClient(routeClient);
      setMembership(result.role === 'MANAGER' ? 'manager' : 'forbidden');
    }).catch((error: unknown) => {
      if (!active) return;
      setCheckedRouteClient(routeClient);
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setMembership('not-found');
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setMembership('forbidden');
      else setMembership('failed');
    });
    return () => { active = false; };
  }, [routeClient]);

  return { routeClient, canonicalClient, membership: checkedRouteClient === routeClient ? membership : 'loading' };
}
