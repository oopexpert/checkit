package de.oopexpert.checkit.domain.identity;

public record AuthenticatedUser(String username, boolean passwordChangeRequired, boolean canManageUsers,
        boolean canManageClients) { }
