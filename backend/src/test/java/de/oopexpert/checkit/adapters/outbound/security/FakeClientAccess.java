package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeClientAccess extends ClientAccessPort {
    private final java.util.Set<Long> manageableClients = java.util.concurrent.ConcurrentHashMap.newKeySet();
    private volatile java.util.Map<Long, de.oopexpert.checkit.domain.client.ClientRole> clientRoles = java.util.Map.of();
    private volatile boolean authoritiesAvailable = true;
    private final java.util.List<String> calls = new java.util.ArrayList<>();
    private final java.util.Map<String, RuntimeException> failures = new java.util.LinkedHashMap<>();
    private final java.util.Set<Long> registeredClients = java.util.concurrent.ConcurrentHashMap.newKeySet();

    public FakeClientAccess() { }
    public void allowManager(long clientId) { manageableClients.add(clientId); }
    public void reset() { manageableClients.clear(); registeredClients.clear(); clientRoles = java.util.Map.of(); authoritiesAvailable = true; calls.clear(); failures.clear(); }
    public java.util.List<String> calls() { return java.util.List.copyOf(calls); }
    public void clearCalls() { calls.clear(); }
    public void failNext(String call, RuntimeException failure) { failures.put(call, failure); }
    private void called(String call) {
        calls.add(call);
        RuntimeException failure = failures.remove(call);
        if (failure != null) throw failure;
    }
    public void setClientRoles(java.util.Map<Long, de.oopexpert.checkit.domain.client.ClientRole> roles) {
        clientRoles = java.util.Map.copyOf(roles);
    }
    public void setAuthoritiesAvailable(boolean available) { authoritiesAvailable = available; }
    @Override public void ensureAuthorities() {
        called("ensureAuthorities");
        if (!authoritiesAvailable) throw new de.oopexpert.checkit.domain.assignment.RightsSetupUnavailableException(
                new IllegalStateException("test setup unavailable"));
    }
    @Override public void registerClient(long clientId) { registeredClients.add(clientId); }
    @Override public void ensureRegistered(long clientId) { called("ensureRegistered:" + clientId); registeredClients.add(clientId); }
    @Override public void unregisterClient(long clientId) { called("unregisterClient:" + clientId); registeredClients.remove(clientId); }
    @Override public void ensureUnregistered(long clientId) { called("ensureUnregistered:" + clientId); registeredClients.remove(clientId); }
    @Override public boolean canManage(long clientId) { return manageableClients.contains(clientId); }
    @Override public boolean canInspect(long clientId) { return false; }
    @Override public java.util.Map<Long, de.oopexpert.checkit.domain.client.ClientRole> myClientRoles() {
        return authoritiesAvailable ? clientRoles : java.util.Map.of();
    }
}
