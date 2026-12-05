# CheckIt Frontend. Build-Kontext ist das Repo-Wurzelverzeichnis (siehe docker-compose.yml):
#   docker build -f frontend/Dockerfile .

# ---- Build ------------------------------------------------------------------------------------------------------
FROM node:24-slim AS build
WORKDIR /build

# Abhaengigkeiten zuerst (eigene Schicht); reproduzierbar ueber package-lock.json
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
# Typpruefung + Produktions-Build; Tests laufen laut README auf dem Host
RUN npm run build

# ---- Laufzeit ---------------------------------------------------------------------------------------------------
FROM nginx:1.30-alpine AS runtime

COPY frontend/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /build/dist /usr/share/nginx/html

# Nicht-Root-Betrieb: nginx.conf nutzt nur /tmp (PID, Temp-Dateien) und den unprivilegierten Port 8080
USER nginx
EXPOSE 8080

# Healthcheck steht in docker-compose.yml; Start im Vordergrund (Basis-Image-Standard)
CMD ["nginx", "-g", "daemon off;"]
