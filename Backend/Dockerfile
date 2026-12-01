FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restore using project files first so dependency layers cache across code changes.
COPY src/kecas.domain/kecas.domain.csproj src/kecas.domain/
COPY src/kecas.application/kecas.application.csproj src/kecas.application/
COPY src/kecas.infrastructure/kecas.infrastructure.csproj src/kecas.infrastructure/
COPY src/kecas.api/kecas.api.csproj src/kecas.api/
RUN dotnet restore src/kecas.api/kecas.api.csproj

COPY src/ src/
RUN dotnet publish src/kecas.api/kecas.api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
ENV ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080

ENTRYPOINT ["dotnet", "kecas.api.dll"]
