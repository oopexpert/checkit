package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.assignment.UserSelectionUnavailableException;
import de.oopexpert.checkit.domain.assignment.AssignmentChange;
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
    private final java.util.Map<Long, java.util.LinkedHashSet<String>> assignedInspectorsByClient = new java.util.LinkedHashMap<>();
    private final java.util.Map<Long, List<String>> associatesByClient = new java.util.LinkedHashMap<>();
    private final java.util.Map<Long, java.util.LinkedHashSet<String>> assignedAssociatesByClient = new java.util.LinkedHashMap<>();
    private final java.util.Map<Long, List<String>> explicitInspectorsByClient = new java.util.LinkedHashMap<>();
    private boolean userSelectionAvailable = true;
    private boolean assignmentFailure;
    private boolean revokeFailure;
    private final Set<String> partialRevokes = new java.util.LinkedHashSet<>();
    private final List<String> callLog = new java.util.ArrayList<>();
    private final java.util.Map<String, RuntimeException> callFailures = new java.util.LinkedHashMap<>();
    private final Set<String> readerUsers = new java.util.LinkedHashSet<>();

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
    public void setAssociates(long clientId, List<String> values) { associatesByClient.put(clientId, normalized(values)); }
    public void setInspectRightHolders(long clientId, List<String> values) {
        inspectorsByClient.put(clientId, normalized(values));
    }
    public void setExplicitInspectors(long clientId, List<String> values) {
        explicitInspectorsByClient.put(clientId, normalized(values));
    }
    public void addInspector(long clientId, String username) {
        var users = new LinkedHashSet<>(inspectorsByClient.getOrDefault(clientId, List.of()));
        users.add(normalize(username));
        inspectorsByClient.put(clientId, List.copyOf(users));
    }
    public void setUserSelectionAvailable(boolean available) { userSelectionAvailable = available; }
    public void setAssignmentFailure(boolean failure) { assignmentFailure = failure; }
    public void setRevokeFailure(boolean failure) { revokeFailure = failure; }
    public List<String> calls() { return List.copyOf(callLog); }
    public void clearCalls() { callLog.clear(); }
    public void failNext(String call, RuntimeException failure) { callFailures.put(call, failure); }
    public void setReader(String username, boolean enabled) {
        if (enabled) readerUsers.add(normalize(username)); else readerUsers.remove(normalize(username));
    }
    public boolean hasReader(String username) { return readerUsers.contains(normalize(username)); }
    private void called(String call) {
        callLog.add(call);
        RuntimeException failure = callFailures.remove(call);
        if (failure != null) throw failure;
    }
    public void reset() {
        usernames = List.of(); technicalUsernames = List.of(); administratorNames = Set.of();
        managersByClient.clear(); inspectorsByClient.clear(); explicitInspectorsByClient.clear(); assignedManagersByClient.clear(); assignedInspectorsByClient.clear();
        associatesByClient.clear(); assignedAssociatesByClient.clear();
        userSelectionAvailable = true; assignmentFailure = false; revokeFailure = false; partialRevokes.clear();
        callLog.clear(); callFailures.clear(); readerUsers.clear();
    }

    @Override public List<String> listUsernames() {
        called("listUsernames");
        if (!userSelectionAvailable) throw new UserSelectionUnavailableException();
        return usernames.stream().filter(name -> !administratorNames.contains(name))
                .filter(name -> !technicalUsernames.contains(name)).toList();
    }
    @Override public boolean userExists(String username) {
        called("userExists:" + normalize(username));
        if (!userSelectionAvailable) throw new UserSelectionUnavailableException();
        return usernames.stream().anyMatch(normalize(username)::equals)
                || technicalUsernames.contains(normalize(username))
                || administratorNames.contains(normalize(username));
    }
    @Override public Set<String> administrators() { called("administrators"); return administratorNames; }
    @Override public List<String> managers(long clientId) {
        called("managers:" + clientId);
        java.util.LinkedHashSet<String> result = new java.util.LinkedHashSet<>(managersByClient.getOrDefault(clientId, List.of()));
        result.addAll(assignedManagersByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()));
        return List.copyOf(result);
    }
    @Override public List<String> viewRightHolders(long clientId) {
        called("viewRightHolders:" + clientId);
        LinkedHashSet<String> result = new LinkedHashSet<>(associatesByClient.getOrDefault(clientId, List.of()));
        result.addAll(assignedAssociatesByClient.getOrDefault(clientId, new LinkedHashSet<>()));
        result.addAll(managers(clientId));
        return List.copyOf(result);
    }
    @Override public List<String> associates(long clientId) {
        called("associates:" + clientId);
        Set<String> managers = Set.copyOf(managers(clientId));
        return viewRightHolders(clientId).stream()
                .filter(name -> !managers.contains(name))
                .filter(name -> !administratorNames.contains(name))
                .filter(name -> !technicalUsernames.contains(name)).toList();
    }
    @Override public List<String> inspectRightHolders(long clientId) {
        java.util.LinkedHashSet<String> result = new java.util.LinkedHashSet<>(inspectorsByClient.getOrDefault(clientId, List.of()));
        result.addAll(explicitInspectorsByClient.getOrDefault(clientId, List.of()));
        result.addAll(assignedInspectorsByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()));
        result.addAll(managers(clientId));
        return List.copyOf(result);
    }
    @Override public List<String> inspectors(long clientId) {
        java.util.LinkedHashSet<String> result = new java.util.LinkedHashSet<>(explicitInspectorsByClient.getOrDefault(clientId, List.of()));
        result.addAll(assignedInspectorsByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()));
        return List.copyOf(result);
    }
    @Override public AssignmentChange assignInspector(long clientId, String username) {
        String normalized = normalize(username);
        if (managers(clientId).contains(normalized)) {
            throw new de.oopexpert.checkit.domain.shared.FieldConflictException("INSPECTOR_VIA_MANAGER",
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "INSPECTOR_VIA_MANAGER")));
        }
        if (!associates(clientId).contains(normalized)) {
            throw new de.oopexpert.checkit.domain.shared.FieldConflictException("ASSOCIATE_REQUIRED",
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_REQUIRED")));
        }
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        if (inspectors(clientId).contains(normalized)) return AssignmentChange.UNCHANGED;
        return assignedInspectorsByClient.computeIfAbsent(clientId, ignored -> new java.util.LinkedHashSet<>())
                .add(normalized) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public AssignmentChange revokeInspector(long clientId, String username) {
        String normalized = normalize(username);
        if (managers(clientId).contains(normalized) && !inspectors(clientId).contains(normalized)) {
            throw new de.oopexpert.checkit.domain.shared.FieldConflictException("INSPECTOR_VIA_MANAGER", List.of());
        }
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        boolean assigned = assignedInspectorsByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()).remove(normalized);
        List<String> explicit = explicitInspectorsByClient.getOrDefault(clientId, List.of());
        explicitInspectorsByClient.put(clientId, explicit.stream().filter(name -> !name.equals(normalized)).toList());
        AssignmentChange configured = managers(clientId).contains(normalized)
                ? AssignmentChange.UNCHANGED : removeConfiguredInspector(clientId, normalized);
        return assigned || explicit.contains(normalized) || configured == AssignmentChange.CHANGED
                ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }

    private AssignmentChange removeConfiguredInspector(long clientId, String username) {
        List<String> configured = inspectorsByClient.getOrDefault(clientId, List.of());
        if (!configured.contains(username)) return AssignmentChange.UNCHANGED;
        inspectorsByClient.put(clientId, configured.stream().filter(name -> !name.equals(username)).toList());
        return AssignmentChange.CHANGED;
    }
    @Override public AssignmentChange assignManager(long clientId, String username) {
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        return assignedManagersByClient.computeIfAbsent(clientId, ignored -> new java.util.LinkedHashSet<>())
                .add(normalize(username)) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public AssignmentChange assignAssociate(long clientId, String username) {
        called("assignAssociate:" + clientId + ":" + normalize(username));
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        if (associatesByClient.getOrDefault(clientId, List.of()).contains(normalize(username))) {
            return AssignmentChange.UNCHANGED;
        }
        return assignedAssociatesByClient.computeIfAbsent(clientId, ignored -> new LinkedHashSet<>())
                .add(normalize(username)) ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public AssignmentChange revokeManager(long clientId, String username) {
        String key = clientId + ":" + normalize(username);
        if (partialRevokes.remove(key)) return AssignmentChange.CHANGED;
        if (assignmentFailure) throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        if (revokeFailure) {
            assignedManagersByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()).remove(normalize(username));
            List<String> configured = managersByClient.getOrDefault(clientId, List.of());
            managersByClient.put(clientId, configured.stream().filter(name -> !name.equals(normalize(username))).toList());
            partialRevokes.add(key);
            revokeFailure = false;
            throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
        }
        if (managersByClient.getOrDefault(clientId, List.of()).contains(normalize(username))) {
            List<String> remaining = managersByClient.get(clientId).stream()
                    .filter(name -> !name.equals(normalize(username))).toList();
            managersByClient.put(clientId, remaining);
            return AssignmentChange.CHANGED;
        }
        java.util.Set<String> managers = assignedManagersByClient.get(clientId);
        return managers != null && managers.remove(normalize(username))
                ? AssignmentChange.CHANGED : AssignmentChange.UNCHANGED;
    }
    @Override public de.oopexpert.checkit.domain.assignment.AssociateRevocation revokeAssociate(long clientId, String username) {
        String normalized = normalize(username);
        if (!viewRightHolders(clientId).contains(normalized)) {
            return new de.oopexpert.checkit.domain.assignment.AssociateRevocation(false, false);
        }
        if (managers(clientId).contains(normalized)) {
            throw new de.oopexpert.checkit.domain.shared.FieldConflictException("ASSOCIATE_VIA_MANAGER",
                    List.of(new de.oopexpert.checkit.domain.shared.FieldError("username", "ASSOCIATE_VIA_MANAGER")));
        }

        boolean inspectorRevoked = false;
        if (inspectors(clientId).contains(normalized)) {
            called("revoke_associate_before_inspector_revoke");
            removeInspector(clientId, normalized);
            inspectorRevoked = true;
        }

        boolean associatePresent = associatesByClient.getOrDefault(clientId, List.of()).contains(normalized)
                || assignedAssociatesByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()).contains(normalized);
        if (!associatePresent) {
            return new de.oopexpert.checkit.domain.assignment.AssociateRevocation(false, inspectorRevoked);
        }
        try {
            called("revoke_associate_before_associate_revoke");
            associatesByClient.put(clientId, associatesByClient.getOrDefault(clientId, List.of()).stream()
                    .filter(name -> !name.equals(normalized)).toList());
            assignedAssociatesByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()).remove(normalized);
            return new de.oopexpert.checkit.domain.assignment.AssociateRevocation(true, inspectorRevoked);
        } catch (RuntimeException failure) {
            if (inspectorRevoked) {
                throw new de.oopexpert.checkit.domain.assignment.AssignmentIncompleteException();
            }
            throw failure;
        }
    }

    private void removeInspector(long clientId, String username) {
        assignedInspectorsByClient.getOrDefault(clientId, new java.util.LinkedHashSet<>()).remove(username);
        explicitInspectorsByClient.put(clientId, explicitInspectorsByClient.getOrDefault(clientId, List.of()).stream()
                .filter(name -> !name.equals(username)).toList());
        List<String> configured = inspectorsByClient.getOrDefault(clientId, List.of());
        inspectorsByClient.put(clientId, configured.stream().filter(name -> !name.equals(username)).toList());
    }
    @Override public void reconcileReaders(java.util.Collection<String> usernames) {
        called("reconcileReaders");
        for (String username : usernames) {
            if (managersByClient.values().stream().anyMatch(names -> names.contains(normalize(username)))
                    || assignedManagersByClient.values().stream().anyMatch(names -> names.contains(normalize(username)))) {
                readerUsers.add(normalize(username));
            }
        }
    }
    @Override public void releaseReaders(long clientId, java.util.Collection<String> usernames) {
        called("releaseReaders:" + clientId);
        for (String username : usernames) {
            String normalized = normalize(username);
            boolean otherMandate = managersByClient.entrySet().stream()
                    .filter(entry -> entry.getKey() != clientId)
                    .anyMatch(entry -> entry.getValue().contains(normalized))
                    || assignedManagersByClient.entrySet().stream()
                            .filter(entry -> entry.getKey() != clientId)
                            .anyMatch(entry -> entry.getValue().contains(normalized));
            if (!otherMandate) readerUsers.remove(normalized);
        }
    }

    private static List<String> normalized(List<String> values) {
        return List.copyOf(new LinkedHashSet<>(values.stream().map(FakeClientAssignment::normalize).toList()));
    }
    private static String normalize(String value) { return value.trim().toLowerCase(Locale.ROOT); }
}
