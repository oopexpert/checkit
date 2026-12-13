package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import java.util.Map;
import de.oopexpert.checkit.domain.client.ClientRole;

@Injectable(profiles = "port")
public class ClientAccessPort {
    public ClientAccessPort() { }

    public void ensureAuthorities() { throw new UnsupportedOperationException(); }
    public void registerClient(long clientId) { throw new UnsupportedOperationException(); }
    public void ensureRegistered(long clientId) { throw new UnsupportedOperationException(); }
    public void unregisterClient(long clientId) { throw new UnsupportedOperationException(); }
    public void ensureUnregistered(long clientId) { throw new UnsupportedOperationException(); }
    public boolean canManage(long clientId) { throw new UnsupportedOperationException(); }
    public boolean canInspect(long clientId) { throw new UnsupportedOperationException(); }
    public Map<Long, ClientRole> myClientRoles() { throw new UnsupportedOperationException(); }
}
