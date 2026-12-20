package de.oopexpert.checkit;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * Schutz gegen Rueckfall: Fehlercodes werden in Domain, Anwendung und HTTP-Eingangsadapter
 * ausschliesslich ueber {@link de.oopexpert.checkit.domain.shared.ErrorCodes} referenziert.
 * Kommentare und Javadoc werden nicht ausgewertet.
 */
class ErrorCodeLiteralsTest {

    private static final int MINIMUM_FILES = 50;
    private static final Pattern ERROR_CODE_LITERAL = Pattern.compile("[A-Z][A-Z0-9_]{4,}");

    /**
     * Bewusst erlaubte Uppercase-Literale, die keine Fehlercodes sind.
     */
    private static final Set<String> ALLOWED_LITERALS = Set.of(
            // Referenzarten (bewusst keine Fehlercodes, Teil 1)
            "UNIT_UNDER_TEST",
            "PROFILE",
            "CATEGORY",
            "QUALITY_ELEMENT",
            // Bewertungszustaende (bewusst keine Fehlercodes, Teil 1)
            "RATED",
            "REASONED",
            "MISSING",
            // Begruendungsebenen (bewusst keine Fehlercodes, Teil 1)
            "UNIT",
            "ITEM",
            "RATING",
            // HTTP-Methoden in adapters/inbound
            "DELETE",
            "OPTIONS");

    @Test
    void sourcePackagesDoNotContainErrorCodeLiterals() throws IOException {
        Path sourceRoot = locateSourceRoot();
        Path basePackage = sourceRoot.resolve(Path.of("de", "oopexpert", "checkit"));
        Path errorCodesFile = basePackage.resolve(Path.of("domain", "shared", "ErrorCodes.java")).toAbsolutePath()
                .normalize();

        List<Path> files = new ArrayList<>();
        List<Path> packages = List.of(Path.of("domain"), Path.of("application"), Path.of("adapters", "inbound"));
        for (Path packagePath : packages) {
            Path directory = basePackage.resolve(packagePath);
            if (!Files.isDirectory(directory)) {
                continue;
            }
            try (Stream<Path> stream = Files.walk(directory)) {
                stream.filter(Files::isRegularFile)
                        .filter(path -> path.toString().endsWith(".java"))
                        .filter(path -> !path.toAbsolutePath().normalize().equals(errorCodesFile))
                        .forEach(files::add);
            }
        }

        assertTrue(files.size() >= MINIMUM_FILES,
                () -> "Zu wenige Quelldateien gelesen: " + files.size() + " (erwartet mindestens "
                        + MINIMUM_FILES + ") unter " + sourceRoot.toAbsolutePath());

        List<String> violations = new ArrayList<>();
        for (Path file : files) {
            String relative = sourceRoot.relativize(file).toString().replace('\\', '/');
            for (Literal literal : findLiterals(file)) {
                if (!ALLOWED_LITERALS.contains(literal.value())) {
                    violations.add(relative + ":" + literal.line() + ": \"" + literal.value() + "\"");
                }
            }
        }

        assertTrue(violations.isEmpty(),
                () -> "Fehlercode-Literale statt ErrorCodes.X gefunden:\n" + String.join("\n", violations));
    }

    private static Path locateSourceRoot() {
        Path mavenWorkingDirectory = Path.of("src", "main", "java");
        if (Files.isDirectory(mavenWorkingDirectory)) {
            return mavenWorkingDirectory;
        }
        Path repositoryLayout = Path.of("backend", "src", "main", "java");
        if (Files.isDirectory(repositoryLayout)) {
            return repositoryLayout;
        }
        throw new AssertionError("Quellverzeichnis nicht gefunden: " + mavenWorkingDirectory.toAbsolutePath()
                + " (auch nicht " + repositoryLayout.toAbsolutePath() + "); Arbeitsverzeichnis: "
                + Path.of("").toAbsolutePath());
    }

    private static List<Literal> findLiterals(Path file) throws IOException {
        String source = Files.readString(file, StandardCharsets.UTF_8);
        List<Literal> literals = new ArrayList<>();
        int line = 1;
        int index = 0;
        int length = source.length();
        while (index < length) {
            char current = source.charAt(index);
            if (current == '\n') {
                line++;
                index++;
                continue;
            }
            if (current == '/' && index + 1 < length && source.charAt(index + 1) == '/') {
                index += 2;
                while (index < length && source.charAt(index) != '\n') {
                    index++;
                }
                continue;
            }
            if (current == '/' && index + 1 < length && source.charAt(index + 1) == '*') {
                index += 2;
                while (index + 1 < length
                        && !(source.charAt(index) == '*' && source.charAt(index + 1) == '/')) {
                    if (source.charAt(index) == '\n') {
                        line++;
                    }
                    index++;
                }
                index += 2;
                continue;
            }
            if (current == '"') {
                if (index + 2 < length && source.charAt(index + 1) == '"'
                        && source.charAt(index + 2) == '"') {
                    index += 3;
                    while (index + 2 < length && !(source.charAt(index) == '"'
                            && source.charAt(index + 1) == '"' && source.charAt(index + 2) == '"')) {
                        if (source.charAt(index) == '\n') {
                            line++;
                        }
                        index++;
                    }
                    index += 3;
                    continue;
                }
                int startLine = line;
                index++;
                StringBuilder value = new StringBuilder();
                while (index < length) {
                    char character = source.charAt(index);
                    if (character == '\\') {
                        if (index + 1 < length && source.charAt(index + 1) == '\n') {
                            line++;
                        }
                        index += 2;
                        continue;
                    }
                    if (character == '"') {
                        index++;
                        break;
                    }
                    if (character == '\n') {
                        line++;
                    }
                    value.append(character);
                    index++;
                }
                String literal = value.toString();
                if (ERROR_CODE_LITERAL.matcher(literal).matches()) {
                    literals.add(new Literal(startLine, literal));
                }
                continue;
            }
            if (current == '\'') {
                index++;
                while (index < length) {
                    char character = source.charAt(index);
                    if (character == '\\') {
                        index += 2;
                        continue;
                    }
                    if (character == '\'') {
                        index++;
                        break;
                    }
                    if (character == '\n') {
                        line++;
                    }
                    index++;
                }
                continue;
            }
            index++;
        }
        return literals;
    }

    private record Literal(int line, String value) { }
}
