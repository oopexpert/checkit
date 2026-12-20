package de.oopexpert.checkit.domain.shared;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ErrorCodesTest {

    private static final String UPPER_SNAKE_CASE = "[A-Z][A-Z0-9_]*";

    @Test
    void containsConstants() {
        assertFalse(constants().isEmpty(), "ErrorCodes muss mindestens eine Konstante definieren");
    }

    @Test
    void everyConstantValueEqualsItsName() {
        for (Field field : constants()) {
            assertEquals(field.getName(), fieldValue(field),
                    "Wert muss dem Namen der Konstante entsprechen: " + field.getName());
        }
    }

    @Test
    void everyConstantValueIsUpperSnakeCase() {
        for (Field field : constants()) {
            String value = fieldValue(field);
            assertTrue(value.matches(UPPER_SNAKE_CASE),
                    "Wert muss UPPER_SNAKE_CASE sein: " + field.getName() + "=" + value);
        }
    }

    @Test
    void noConstantValueIsDefinedTwice() {
        Set<String> seen = new HashSet<>();
        for (Field field : constants()) {
            String value = fieldValue(field);
            assertTrue(seen.add(value),
                    "Wert mehrfach vergeben: " + value + " (Konstante " + field.getName() + ")");
        }
    }

    private static List<Field> constants() {
        List<Field> constants = new ArrayList<>();
        collectConstants(ErrorCodes.class, constants);
        return constants;
    }

    private static void collectConstants(Class<?> type, List<Field> constants) {
        for (Field field : type.getDeclaredFields()) {
            int modifiers = field.getModifiers();
            if (Modifier.isStatic(modifiers) && Modifier.isFinal(modifiers)
                    && field.getType() == String.class) {
                constants.add(field);
            }
        }
        for (Class<?> nested : type.getDeclaredClasses()) {
            collectConstants(nested, constants);
        }
    }

    private static String fieldValue(Field field) {
        try {
            return (String) field.get(null);
        } catch (IllegalAccessException e) {
            throw new AssertionError("Konstante nicht lesbar: " + field.getName(), e);
        }
    }
}
