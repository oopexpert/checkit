package de.oopexpert.checkit.adapters.outbound.security;

import de.oopexpert.security.domain.model.SecuredObject;

public record ClientSecuredObject(long id) implements SecuredObject {
    @Override public long getId() { return id; }
    @Override public String getTypeId() { return ClientSecuredObject.class.getName(); }
}
