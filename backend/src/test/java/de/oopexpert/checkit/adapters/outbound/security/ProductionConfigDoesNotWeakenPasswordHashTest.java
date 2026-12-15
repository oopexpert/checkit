package de.oopexpert.checkit.adapters.outbound.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

class ProductionConfigDoesNotWeakenPasswordHashTest {

    private static final String SETTING = "CHECKIT_PASSWORD_HASH_ITERATIONS";
    private static final Path REPOSITORY_ROOT = Path.of("..").toAbsolutePath().normalize();

    @Test
    void operatingAndExampleConfigurationMustNotContainHashOverride() throws IOException {
        Path deployment = REPOSITORY_ROOT.resolve("deployment");
        assertTrue(Files.isDirectory(deployment), "deployment-Verzeichnis fehlt");
        List<Path> deploymentFiles;
        try (var paths = Files.walk(deployment)) {
            deploymentFiles = paths.filter(Files::isRegularFile).toList();
        }
        assertFalse(deploymentFiles.isEmpty(), "deployment enthaelt keine pruefbaren Dateien");
        for (Path file : deploymentFiles) {
            assertFalse(Files.readString(file).contains(SETTING),
                    "Betriebskonfiguration darf " + SETTING + " nicht enthalten: " + file);
        }
        Path example = REPOSITORY_ROOT.resolve(".env.example");
        assertTrue(Files.isRegularFile(example), ".env.example fehlt");
        assertFalse(Files.readString(example).contains(SETTING), ".env.example darf " + SETTING + " nicht enthalten");
    }

    @Test
    void composeMustForwardOnlyAnEmptyDefaultOverride() throws IOException {
        Path compose = REPOSITORY_ROOT.resolve("docker-compose.yml");
        assertTrue(Files.isRegularFile(compose), "docker-compose.yml fehlt");
        List<String> assignments = Files.readAllLines(compose).stream()
                .map(String::trim).filter(line -> line.startsWith(SETTING + ":")).toList();

        assertEquals(List.of(SETTING + ": ${CHECKIT_PASSWORD_HASH_ITERATIONS:-}"), assignments,
                "Compose muss den Override ausschliesslich mit leerem Standard durchreichen");
    }
}
