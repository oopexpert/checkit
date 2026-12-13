package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.identity.AccessDeniedException;
import de.oopexpert.checkit.domain.identity.PasswordChangeRequiredException;
import de.oopexpert.oopdi.annotation.Injectable;
@Injectable
public class ClientAccessService {
    private final AuthenticationPort authentication;
    private final ClientAccessPort clientAccess;

    public ClientAccessService(AuthenticationPort authentication, ClientAccessPort clientAccess) {
        this.authentication = authentication;
        this.clientAccess = clientAccess;
    }

    public void ensureAuthorities() {
        var user = authentication.currentUser();
        if (user.passwordChangeRequired()) throw new PasswordChangeRequiredException();
        if (!user.canManageClients()) throw new AccessDeniedException();
        clientAccess.ensureAuthorities();
    }

    public boolean canManage(long clientId) { return clientAccess.canManage(clientId); }
    public boolean canInspect(long clientId) { return clientAccess.canInspect(clientId); }
    public java.util.Map<Long, de.oopexpert.checkit.domain.client.ClientRole> myClientRoles() {
        return clientAccess.myClientRoles();
    }
}
