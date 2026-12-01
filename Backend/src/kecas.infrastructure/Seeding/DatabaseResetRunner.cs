namespace kecas.infrastructure.Seeding;

using System.Diagnostics;
using kecas.application;
using kecas.infrastructure.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// Clears operational and catalog tables so testing can start from a clean
/// slate while preserving users, roles, permissions, sessions, and operators.
/// Run with: dotnet run --project src/kecas.api -- reset-data
/// </summary>
public static class DatabaseResetRunner
{
    public static async Task RunAsync()
    {
        Console.WriteLine("KeCaS database reset starting (preserving users, roles, sessions, operators)...");
        var stopwatch = Stopwatch.StartNew();

        DotEnv.Load();

        var configuration = new ConfigurationBuilder()
            .AddEnvironmentVariables()
            .Build();

        var services = new ServiceCollection();
        services.AddApplication();
        services.AddInfrastructure(configuration);

        await using var provider = services.BuildServiceProvider();
        var context = provider.GetRequiredService<ApplicationDbContext>();

        Console.WriteLine("Applying pending migrations (if any)...");
        await context.Database.MigrateAsync();

        await PrintCountsAsync("Before reset", context);

        await using var tx = await context.Database.BeginTransactionAsync();

        await context.Payments.ExecuteDeleteAsync();
        await context.Bookings.ExecuteDeleteAsync();
        await context.Trips.ExecuteDeleteAsync();
        await context.Shifts.ExecuteDeleteAsync();
        await context.Fares.ExecuteDeleteAsync();
        await context.RouteStops.ExecuteDeleteAsync();
        await context.Routes.ExecuteDeleteAsync();
        await context.Stops.ExecuteDeleteAsync();
        await context.Zones.ExecuteDeleteAsync();
        await context.Vehicles.ExecuteDeleteAsync();
        await context.Drivers.ExecuteDeleteAsync();
        await context.Notices.ExecuteDeleteAsync();
        await context.Feedback.ExecuteDeleteAsync();
        await context.AuditEvents.ExecuteDeleteAsync();

        await tx.CommitAsync();

        await PrintCountsAsync("After reset", context);

        stopwatch.Stop();
        Console.WriteLine($"KeCaS database reset finished in {stopwatch.Elapsed.TotalSeconds:F1}s.");
    }

    private static async Task PrintCountsAsync(string label, ApplicationDbContext context)
    {
        var users = await context.Users.CountAsync();
        var operators = await context.Operators.CountAsync();
        var vehicles = await context.Vehicles.CountAsync();
        var drivers = await context.Drivers.CountAsync();
        var routes = await context.Routes.CountAsync();
        var fares = await context.Fares.CountAsync();
        var trips = await context.Trips.CountAsync();
        var bookings = await context.Bookings.CountAsync();
        var payments = await context.Payments.CountAsync();

        Console.WriteLine(
            $"{label}: users={users}, operators={operators}, vehicles={vehicles}, drivers={drivers}, " +
            $"routes={routes}, fares={fares}, trips={trips}, bookings={bookings}, payments={payments}");
    }
}
