package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.AssignmentChange;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Injectable(profiles = "test")
public class FakeClientAssignment extends ClientAssignmentPort {
    private List<String> usernames = List.of();
    private List<String> technicalUsernames = List.of();
    private Set<String> administratorNames = Set.of();
    private final java.util.Map<Long, List<String>> managersByClient = new java.util.LinkedHashMap<>();
    private final java.util.Map<Long, List<String>> inspectorsByClient = new java.util.LinkedHashMap<>();
    private final java.util.Map<Long, java.util.LinkedHashSet<String>> assignedManagersByClient = new java.util.LinkedHashMap<>();
    private boolean userSelectionAvailable = true;
    private boolean assignmentFailure;

    public FakeClientAssignment() { }

    public void setUsernames(List<String> values) { usernames = normalized(values); }
    public void setTechnicalUsernames(List<String> values) { technicalUsernames = normalized(values); }
    public void setAdministrators(Set<String> values) {
        administratorNames = values.stream().map(FakeClientAssignment::normalize)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
    }
    public void addUsername(String username) {
        usernames = normalized(java.util.stream.Stream.concat(usernames.stream(), java.util.stream.Stream.of(username)).toList());
    }
    public void setManagers(long clientId, List<String> values) { managersByClient.put(clientId, normalized(values)); }
    public void setInspectRightHolders(long clientId, List<String> values) {
        inspectorsByClient.put(clientId, normalized(values));
    }
    public void setUserSelectionAvailable(boolean available) { userSelectionAvailable = available; }
    public void setAssignmentFailure(boolean failure) { assignmentFailure = failure; }
    public void reset() {
        usernames = List.of(); technicalUsernames = List.of(); administratorNames = Set.of();
        managersByClient.clear(); inspectorsByClient.clear(); assignedManagersByClient.clear();
        userSelectionAvailable = true; assignmentFailure = false;
    }

    @Override public List<String> listUsernames() {
        if (!userSelectionAvailable) throw new UserSelectionUnavailableException();
        return usernames.stream().filter(name -> !administratorNames.contains(name))
                .filter(name -> !technicalUsernames.contains(name)).toList();
    }
    @Override public boolean userExists(String username) {
        return usernames.stream().anyMatch(normalize(username)::equals)
                || technicalUsernames.contains(normalize(username))
                || administratorNames.contains(normalize(username));
    }
    @Override public Set<String> administrators() { return administratorNames; }
    @Override public List<String> managers(long clientId) {
        java.util.LinkedHashSet<String> result = new java.util.LinkedHashSet<>(managersByClient.getOrDefault(clientId, List.of()));
        result.addAll(assignedManagersByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()));
        return List.copyOf(result);
    }
    @Override public List<String> inspectRightHolders(long clientId) {
        return inspectorsByClient.getOrDefault(clientId, List.of());
    }
    @Override public AssignmentChange assignManager(long clientId, String username) {
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.AssignmentIncompleteException();
        return assignedManagersByClient.computeIfAbsent(clientId, ignored -> new java.util.LinkedHashSet<>())
                .add(normalize(username)) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public AssignmentChange revokeManager(long clientId, String username) {
        java.util.Set<String> managers = assignedManagersByClient.get(clientId);
        return managers != null && managers.remove(normalize(username))
                ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public void reconcileReaders(java.util.Collection<String> usernames) { }

    private static List<String> normalized(List<String> values) {
        return List.copyOf(new LinkedHashSet<>(values.stream().map(FakeClientAssignment::normalize).toList()));
    }
    private static String normalize(String value) { return value.trim().toLowerCase(Locale.ROOT); }
}
