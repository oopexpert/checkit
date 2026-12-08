package de.oopexpert.checkit.domain;

public class ClientNotEmptyException extends RuntimeException {
    private final ClientContentCounts counts;

    public ClientNotEmptyException(ClientContentCounts counts) {
        super("CLIENT_NOT_EMPTY");
        this.counts = counts;
    }

    public ClientContentCounts counts() {
        return counts;
    }
}
