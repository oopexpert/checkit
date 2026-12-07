package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeClientAccess extends ClientAccessPort {
    private final java.util.Set<Long> manageableClients = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private volatile boolean authoritiesAvailable = true;

    public FakeClientAccess() { }
    public void allowManager(long clientId) { manageableClients.add(clientId); }
    public void reset() { manageableClients.clear(); authoritiesAvailable = true; }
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
    @Override public java.util.List<Long> myClients() { return java.util.List.of(); }
}
