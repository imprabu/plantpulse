# Build stage
FROM eclipse-temurin:21-jdk-jammy AS build
ARG PROFILE=dl
ENV ENV=${PROFILE}
WORKDIR /workspace/app
COPY . .
RUN ./gradlew bootJar --no-daemon

# Runtime stage
FROM eclipse-temurin:21-jre-jammy
ARG APP_VERSION=dev
LABEL org.opencontainers.image.title="plantpulse" \
      org.opencontainers.image.version="${APP_VERSION}"
WORKDIR /app
RUN apt-get update && apt-get install -y curl iputils-ping && rm -rf /var/lib/apt/lists/*
COPY --from=build /workspace/app/build/libs/*.jar app.jar
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
ENV LOG_DIR=/app/logs
ENV APP_VERSION=${APP_VERSION}
# 8080 = API (default), 8081 = worker HTTP, 8000 = JobRunr dashboard (worker)
EXPOSE 8080 8081 8000
VOLUME ["/app/logs"]
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
