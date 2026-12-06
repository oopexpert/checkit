package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable(profiles = "test")
public class FakeClientAccess extends ClientAccessPort {
    public FakeClientAccess() { }
    @Override public void ensureAuthorities() { }
    @Override public void registerClient(long clientId) { }
    @Override public void unregisterClient(long clientId) { }
    @Override public boolean canManage(long clientId) { return false; }
    @Override public boolean canInspect(long clientId) { return false; }
    @Override public java.util.List<Long> myClients() { return java.util.List.of(); }
}
