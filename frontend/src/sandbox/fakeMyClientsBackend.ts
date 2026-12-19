import type { ClientRole, MyClient } from '../api/myClients';

/** Fake response shapes are limited to the proven GET /api/my-clients contract. */
export class FakeMyClientsBackend {
  private clients: MyClient[] = [];

  setClients(clients: MyClient[]): void {
    this.clients = clients.map(({ name, role }) => ({ name, role }));
  }

  list(): Promise<{ clients: MyClient[] }> {
    return Promise.resolve({ clients: this.clients.map(({ name, role }) => ({ name, role })) });
  }
}

export function associateClient(name: string): MyClient {
  const role: ClientRole = 'ASSOCIATE';
  return { name, role };
}
