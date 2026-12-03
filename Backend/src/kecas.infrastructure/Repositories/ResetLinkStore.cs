namespace kecas.infrastructure.Repositories;

using kecas.application.auth.ResetPassword;
using kecas.application.abstractions.clock;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

internal sealed record UsedResetLink(string Fingerprint, DateTime UsedAtUtc);

internal sealed class ResetLinkStore(ApplicationDbContext context) : IResetLinkStore
{
    public static readonly TimeSpan Retention = TimeSpan.FromDays(30);

    public async Task LockUserAsync(Guid userId, CancellationToken cancellationToken) =>
        _ = await context.Database.SqlQuery<Guid>(
            $"SELECT id AS \"Value\" FROM users WHERE id = {userId} FOR UPDATE").ToListAsync(cancellationToken);

    public Task<bool> WasUsedAsync(string fingerprint, DateTime nowUtc, CancellationToken cancellationToken) =>
        context.Set<UsedResetLink>().AnyAsync(x => x.Fingerprint == fingerprint &&
            x.UsedAtUtc > nowUtc - Retention, cancellationToken);

    public void RecordUse(string fingerprint, DateTime nowUtc) =>
        context.Set<UsedResetLink>().Add(new UsedResetLink(fingerprint, nowUtc));
}

internal sealed class ResetLinkCleanup(IServiceScopeFactory scopes, IDateTimeProvider clock,
    ILogger<ResetLinkCleanup> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(12));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var cutoff = clock.UtcNow - ResetLinkStore.Retention;
                await db.Set<UsedResetLink>().Where(x => x.UsedAtUtc <= cutoff).ExecuteDeleteAsync(stoppingToken);
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Could not remove expired reset link fingerprints.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
