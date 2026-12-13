package de.oopexpert.checkit.domain.release;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.function.Consumer;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.schema.Category;
import de.oopexpert.checkit.domain.schema.CheckElement;
import de.oopexpert.checkit.domain.schema.CheckElementType;
import de.oopexpert.checkit.domain.schema.UnitUnderTest;

public final class ContentDigest {
    private static final String FORMAT_VERSION = "v1";

    private ContentDigest() { }

    public static String of(SchemaContent content) {
        CanonicalContent canonical = new CanonicalContent();
        canonical.start();
        canonical.section("categories", content.categories(), SchemaContent.Category::id,
                row -> { canonical.value(row.id()); canonical.value(row.name()); });
        canonical.section("check_element_types", content.checkElementTypes(), SchemaContent.CheckElementType::id,
                row -> { canonical.value(row.id()); canonical.value(row.name()); canonical.value(row.unit()); });
        canonical.section("categorized_check_element_types", content.categorizedCheckElementTypes(),
                SchemaContent.CategorizedCheckElementType::id, row -> {
                    canonical.value(row.id()); canonical.value(row.categoryId());
                    canonical.value(row.checkElementTypeId()); canonical.value(row.importance());
                });
        canonical.section("units_under_test", content.unitsUnderTest(), SchemaContent.UnitUnderTest::id,
                row -> { canonical.value(row.id()); canonical.value(row.categoryId()); canonical.value(row.name()); });
        canonical.section("check_elements", content.checkElements(), SchemaContent.CheckElement::id,
                row -> {
                    canonical.value(row.id()); canonical.value(row.unitUnderTestId());
                    canonical.value(row.categorizedCheckElementTypeId()); canonical.value(row.defaultQuantity());
                });
        return sha256(canonical.text());
    }

    public static String of(ProfileContent content) {
        CanonicalContent canonical = new CanonicalContent();
        canonical.start();
        canonical.section("quality_element_types", content.qualityElementTypes(), ProfileContent.QualityElementType::id,
                row -> { canonical.value(row.id()); canonical.value(row.name()); });
        canonical.section("quality_elements", content.qualityElements(), ProfileContent.QualityElement::id,
                row -> {
                    canonical.value(row.id()); canonical.value(row.qualityElementTypeId());
                    canonical.value(row.categorizedCheckElementTypeId());
                });
        return sha256(canonical.text());
    }

    private static String sha256(String content) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is unavailable", impossible);
        }
    }

    private static final class CanonicalContent {
        private final StringBuilder text = new StringBuilder();

        private void start() { text.append(FORMAT_VERSION).append('\n'); }

        private <T> void section(String name, List<T> rows, java.util.function.ToLongFunction<T> id,
                                 Consumer<T> appendRow) {
            text.append(name).append('\n');
            rows.stream().sorted(java.util.Comparator.comparingLong(id)).forEach(row -> {
                appendRow.accept(row);
                text.append('\n');
            });
        }

        private void value(Object value) {
            if (value == null) {
                text.append("N;");
                return;
            }
            String representation = value instanceof java.math.BigDecimal decimal
                    ? decimal.stripTrailingZeros().toPlainString() : value.toString();
            text.append('V').append(representation.length()).append(':').append(representation).append(';');
        }

        private String text() { return text.toString(); }
    }
}
