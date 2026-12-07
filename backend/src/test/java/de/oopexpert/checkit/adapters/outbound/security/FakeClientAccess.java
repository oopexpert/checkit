package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeClientAccess extends ClientAccessPort {
    private final java.util.Set<Long> manageableClients = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private volatile java.util.Map<Long, de.oopexpert.checkit.domain.ClientRole> clientRoles = java.util.Map.of();
    private volatile boolean authoritiesAvailable = true;

    public FakeClientAccess() { }
    public void allowManager(long clientId) { manageableClients.add(clientId); }
    public void reset() { manageableClients.clear(); clientRoles = java.util.Map.of(); authoritiesAvailable = true; }
    public void setClientRoles(java.util.Map<Long, de.oopexpert.checkit.domain.ClientRole> roles) {
        clientRoles = java.util.Map.copyOf(roles);
    }
    public void setAuthoritiesAvailable(boolean available) { authoritiesAvailable = available; }
    @Override public void ensureAuthorities() {
        if (!authoritiesAvailable) throw new de.oopexpert.checkit.domain.RightsSetupUnavailableException(
                new IllegalStateException("test setup unavailable"));
    }
    @Override public void registerClient(long clientId) { }
    @Override public void ensureRegistered(long clientId) { }
    @Override public void unregisterClient(long clientId) { }
    @Override public boolean canManage(long clientId) { return manageableClients.contains(clientId); }
    @Override public boolean canInspect(long clientId) { return false; }
    @Override public java.util.Map<Long, de.oopexpert.checkit.domain.ClientRole> myClientRoles() {
        return authoritiesAvailable ? clientRoles : java.util.Map.of();
    }
}
