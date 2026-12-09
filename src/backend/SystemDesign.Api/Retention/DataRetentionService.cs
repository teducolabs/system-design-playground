using Microsoft.Extensions.Options;
using SystemDesign.Infrastructure.Retention;

namespace SystemDesign.Api.Retention;

/// <summary>Runs <see cref="DataRetentionCleaner"/> on a schedule (one API instance is assumed)</summary>
public sealed class DataRetentionService(
    IServiceScopeFactory scopes,
    IOptionsMonitor<DataRetentionOptions> options,
    TimeProvider clock,
    ILogger<DataRetentionService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(Math.Max(0, options.CurrentValue.InitialDelaySeconds)), clock, stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                await RunOnceAsync(stoppingToken);
                await Task.Delay(TimeSpan.FromHours(Math.Max(1, options.CurrentValue.IntervalHours)), clock, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // shutting down
        }
    }

    private async Task RunOnceAsync(CancellationToken ct)
    {
        var settings = options.CurrentValue;
        if (!settings.Enabled)
            return;

        try
        {
            var now = clock.GetUtcNow().UtcDateTime;
            using var scope = scopes.CreateScope();
            var result = await scope.ServiceProvider.GetRequiredService<DataRetentionCleaner>().RunAsync(
                purgeDeletedBefore: now.AddDays(-settings.PurgeDeletedAfterDays),
                sessionGuestsSeenBefore: now.AddDays(-settings.SessionGuestDays),
                persistentGuestsSeenBefore: now.AddDays(-settings.InactiveGuestDays),
                ct);

            logger.LogInformation(
                "Data retention: purged {Purged} deleted diagrams, {Inactive} diagrams of inactive guests, {Untracked} untracked diagrams, {Guests} guest records",
                result.PurgedDeletedDiagrams, result.InactiveGuestDiagrams, result.UntrackedDiagrams, result.GuestActivities);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Data retention run failed; it will be retried at the next interval");
        }
    }
}
