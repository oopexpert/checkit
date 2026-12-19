package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Set;
import java.util.Collection;

@Injectable(profiles = "port")
public class ClientAssignmentPort {
    public ClientAssignmentPort() { }

    public List<String> listUsernames() { throw new UnsupportedOperationException(); }
    public boolean userExists(String username) { throw new UnsupportedOperationException(); }
    public Set<String> administrators() { throw new UnsupportedOperationException(); }
    public List<String> managers(long clientId) { throw new UnsupportedOperationException(); }
    public List<String> viewRightHolders(long clientId) { throw new UnsupportedOperationException(); }
    public List<String> associates(long clientId) { throw new UnsupportedOperationException(); }
    public List<String> inspectRightHolders(long clientId) { throw new UnsupportedOperationException(); }
    public List<String> inspectors(long clientId) { throw new UnsupportedOperationException(); }
    public de.oopexpert.checkit.domain.assignment.AssignmentChange assignManager(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public de.oopexpert.checkit.domain.assignment.AssignmentChange assignAssociate(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public de.oopexpert.checkit.domain.assignment.AssignmentChange assignInspector(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public de.oopexpert.checkit.domain.assignment.AssignmentChange revokeManager(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public de.oopexpert.checkit.domain.assignment.AssociateRevocation revokeAssociate(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public de.oopexpert.checkit.domain.assignment.AssignmentChange revokeInspector(long clientId, String username) {
        throw new UnsupportedOperationException();
    }
    public void reconcileReaders(Collection<String> usernames) { throw new UnsupportedOperationException(); }
    public void releaseReaders(long clientId, Collection<String> usernames) { throw new UnsupportedOperationException(); }
}
