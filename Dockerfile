FROM node:22-alpine AS frontend
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /app
COPY pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY src ./src
COPY --from=frontend /app/dist ./src/main/resources/static
RUN mvn -q -B -DskipTests package && java -Djarmode=tools -jar target/sulabh.jar extract --destination out

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /app/out ./
# Starts once and remembers the loaded classes, so that a small server starts about four times faster
RUN java -XX:ArchiveClassesAtExit=app.jsa -XX:+UseSerialGC -Dspring.context.exit=onRefresh "-Dspring.datasource.url=jdbc:h2:mem:x;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE" -jar sulabh.jar \
    && useradd --create-home app && mkdir data && chown app data
USER app
VOLUME /app/data
EXPOSE 8080
CMD ["java", "-XX:SharedArchiveFile=app.jsa", "-XX:TieredStopAtLevel=1", "-XX:+UseSerialGC", "-XX:MaxRAMPercentage=45", "-Xss512k", "-jar", "sulabh.jar"]
