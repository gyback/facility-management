FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
USER $APP_UID
WORKDIR /app
EXPOSE 8080
EXPOSE 8081

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
ARG BUILD_CONFIGURATION=Release
WORKDIR /src
COPY ["global.json", "Directory.Build.props", "./"]
COPY ["FacilityManagementService.API/FacilityManagementService.API.csproj", "FacilityManagementService.API/"]
COPY ["FacilityManagementService.Application/FacilityManagementService.Application.csproj", "FacilityManagementService.Application/"]
COPY ["FacilityManagementService.Domain/FacilityManagementService.Domain.csproj", "FacilityManagementService.Domain/"]
COPY ["FacilityManagementService.Infrastructure/FacilityManagementService.Infrastructure.csproj", "FacilityManagementService.Infrastructure/"]
RUN dotnet restore "FacilityManagementService.API/FacilityManagementService.API.csproj"
COPY . .
WORKDIR "/src/FacilityManagementService.API"
# The OpenAPI document for the frontend is written by CI's build, not inside the image (#17).
RUN dotnet build "./FacilityManagementService.API.csproj" -c $BUILD_CONFIGURATION -o /app/build /p:OpenApiGenerateDocuments=false

FROM build AS publish
ARG BUILD_CONFIGURATION=Release
RUN dotnet publish "./FacilityManagementService.API.csproj" -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false /p:OpenApiGenerateDocuments=false

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "FacilityManagementService.API.dll"]
