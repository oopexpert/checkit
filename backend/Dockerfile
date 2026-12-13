# CheckIt Backend. Build-Kontext ist das Repo-Wurzelverzeichnis (siehe docker-compose.yml):
#   docker build -f backend/Dockerfile .
# Die eingecheckte Bibliotheks-Repository-Struktur (backend/libs-repo, ADR-11) macht den Build ohne Zugangsdaten moeglich.

# ---- Build ------------------------------------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build/backend

# Abhaengigkeiten zuerst (eigene Schicht, wird bei reinen Quelltextaenderungen wiederverwendet)
# Die Wurzel-pom ist Parent des Backends (Version, Compiler-Einstellungen); ohne ihre Modulverzeichnisse reicht sie dafuer aus.
COPY pom.xml /build/pom.xml
COPY backend/pom.xml ./pom.xml
COPY backend/libs-repo ./libs-repo
RUN mvn -B -ntp dependency:go-offline

COPY backend/src ./src
# Tests laufen bewusst nicht im Image-Build (Docker-in-Docker waere noetig); sie laufen laut README auf dem Host.
RUN mvn -B -ntp package -DskipTests

# ---- Laufzeit ---------------------------------------------------------------------------------------------------
FROM eclipse-temurin:21-jre-alpine AS runtime

# Nicht-Root-Benutzer ohne Login-Shell und ohne Heimatverzeichnis-Zwang
RUN addgroup -S checkit && adduser -S -G checkit -H -s /sbin/nologin checkit

WORKDIR /app
COPY --from=build /build/backend/target/checkit-backend.jar /app/checkit-backend.jar
COPY --from=build /build/backend/target/lib /app/lib

USER checkit
EXPOSE 8080

# Der Java-Launcher expandiert das Wildcard "lib/*" vor dem Start (java.class.path enthaelt danach jedes Jar einzeln),
# dadurch findet der oopdi-Klassenpfad-Scan alle Klassen. Konfiguration ausschliesslich per Umgebungsvariablen
# (CHECKIT_DB_URL, CHECKIT_DB_USER, CHECKIT_DB_PASSWORD, ...); im Image steht kein Geheimnis.
# Der Healthcheck (GET /api/health) steht in docker-compose.yml.
ENTRYPOINT ["java", "-cp", "/app/checkit-backend.jar:/app/lib/*", "de.oopexpert.checkit.bootstrap.Main"]
