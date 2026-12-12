package de.oopexpert.checkit.domain;

public class ItemNotRatedException extends RuntimeException {
    public ItemNotRatedException() { super("ITEM_NOT_RATED"); }
}
