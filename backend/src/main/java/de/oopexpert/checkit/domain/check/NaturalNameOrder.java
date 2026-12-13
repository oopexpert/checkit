package de.oopexpert.checkit.domain.check;

import java.util.Comparator;

/** Locale-independent, case-insensitive natural ordering for names such as "WC 2" and "WC 10". */
public final class NaturalNameOrder {
    private NaturalNameOrder() { }

    public static Comparator<String> comparator() {
        return NaturalNameOrder::compare;
    }

    public static int compare(String left, String right) {
        int leftIndex = 0;
        int rightIndex = 0;
        while (leftIndex < left.length() && rightIndex < right.length()) {
            char leftCharacter = left.charAt(leftIndex);
            char rightCharacter = right.charAt(rightIndex);
            if (Character.isDigit(leftCharacter) && Character.isDigit(rightCharacter)) {
                int leftEnd = digitEnd(left, leftIndex);
                int rightEnd = digitEnd(right, rightIndex);
                int numberOrder = compareNumbers(left, leftIndex, leftEnd, right, rightIndex, rightEnd);
                if (numberOrder != 0) return numberOrder;
                leftIndex = leftEnd;
                rightIndex = rightEnd;
                continue;
            }
            int characterOrder = Character.compare(Character.toLowerCase(leftCharacter), Character.toLowerCase(rightCharacter));
            if (characterOrder != 0) return characterOrder;
            leftIndex++;
            rightIndex++;
        }
        int lengthOrder = Integer.compare(left.length() - leftIndex, right.length() - rightIndex);
        return lengthOrder == 0 ? left.compareToIgnoreCase(right) : lengthOrder;
    }

    private static int digitEnd(String value, int start) {
        int end = start;
        while (end < value.length() && Character.isDigit(value.charAt(end))) end++;
        return end;
    }

    private static int compareNumbers(String left, int leftStart, int leftEnd, String right, int rightStart, int rightEnd) {
        while (leftStart < leftEnd - 1 && left.charAt(leftStart) == '0') leftStart++;
        while (rightStart < rightEnd - 1 && right.charAt(rightStart) == '0') rightStart++;
        int lengthOrder = Integer.compare(leftEnd - leftStart, rightEnd - rightStart);
        if (lengthOrder != 0) return lengthOrder;
        int numberOrder = left.substring(leftStart, leftEnd).compareTo(right.substring(rightStart, rightEnd));
        if (numberOrder != 0) return numberOrder;
        return 0;
    }
}
