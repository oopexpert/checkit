package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.PasswordChangeRequiredException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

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
        if (!user.username().equals(AuthenticationPort.SYSTEM_ADMIN_USERNAME) || !user.canManageUsers()) throw new AccessDeniedException();
        clientAccess.ensureAuthorities();
    }

    public boolean canManage(long clientId) { return clientAccess.canManage(clientId); }
    public boolean canInspect(long clientId) { return clientAccess.canInspect(clientId); }
    public List<Long> myClients() { return clientAccess.myClients(); }
}
