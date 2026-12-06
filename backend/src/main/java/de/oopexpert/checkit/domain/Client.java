package de.oopexpert.checkit.domain;

public record Client(long id, ClientName name, long version) {
    public Client(long id, ClientName name) { this(id, name, 0); }
}
