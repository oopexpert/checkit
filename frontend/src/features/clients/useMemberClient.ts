import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchMyClient, type ClientRole } from '../../api/myClients';

export type MemberClientState = 'loading' | 'member' | 'forbidden' | 'not-found' | 'failed';

/** Mandantenzugehörigkeit für Seiten, die Prüfer und Manager erreichen (anders als useManagerClient: Manager-only). */
export function useMemberClient() {
  const { client: routeClient = '' } = useParams();
  const [membership, setMembership] = useState<MemberClientState>('loading');
  const [role, setRole] = useState<ClientRole>();
  const [canonicalClient, setCanonicalClient] = useState(routeClient);
  const [checkedRouteClient, setCheckedRouteClient] = useState('');

  useEffect(() => {
    let active = true;
    setMembership('loading');
    setCanonicalClient(routeClient);
    void fetchMyClient(routeClient).then((result) => {
      if (!active) return;
      setCanonicalClient(result.name);
      setRole(result.role);
      setCheckedRouteClient(routeClient);
      setMembership(result.role === 'ASSOCIATE' ? 'forbidden' : 'member');
    }).catch((error: unknown) => {
      if (!active) return;
      setCheckedRouteClient(routeClient);
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setMembership('not-found');
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setMembership('forbidden');
      else setMembership('failed');
    });
    return () => { active = false; };
  }, [routeClient]);

  return { routeClient, canonicalClient, role, membership: checkedRouteClient === routeClient ? membership : 'loading' as MemberClientState };
}
