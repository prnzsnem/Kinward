FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN ./mvnw -B -ntp package -DskipTests

FROM eclipse-temurin:25-jre
RUN groupadd --system kinward && useradd --system --gid kinward kinward
WORKDIR /app
COPY --from=build --chown=kinward:kinward /build/target/kinward-api-0.2.0.jar app.jar
USER kinward
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
