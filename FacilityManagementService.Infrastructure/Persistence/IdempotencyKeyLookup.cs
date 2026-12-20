using System.Security.Cryptography;
using FacilityManagementService.Application.Persistence;
using Microsoft.EntityFrameworkCore;

namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Queries <see cref="CommandMarker"/> rows untracked to check whether an
/// <c>Idempotency-Key</c> has already been committed and has not expired (ADR-0017, ADR-0019).
/// </summary>
internal sealed class IdempotencyKeyLookup(
    AppDbContext context,
    CommandResultProtector resultProtector,
    TimeProvider timeProvider) : IIdempotencyKeyLookup
{
    public async Task<StoredIdempotencyKey?> FindAsync(
        string scope,
        string key,
        CancellationToken cancellationToken = default)
    {
        var now = timeProvider.GetUtcNow();

        var stored = await context.Set<CommandMarker>()
            .AsNoTracking()
            .Where(marker =>
                marker.Scope == scope &&
                marker.Key == key &&
                marker.ExpiresAt > now &&
                marker.Fingerprint != null &&
                marker.ProtectedResult != null)
            .Select(marker => new { marker.Fingerprint, marker.ProtectedResult })
            .FirstOrDefaultAsync(cancellationToken);

        if (stored is null)
        {
            return null;
        }

        string resultJson;
        try
        {
            resultJson = resultProtector.Unprotect(scope, key, stored.ProtectedResult!);
        }
        catch (CryptographicException exception)
        {
            // The command committed, so running it again could duplicate it; fail the replay
            // instead. This only happens if the result's key was removed too early (ADR-0019).
            throw new InvalidOperationException(
                "A committed command result for this Idempotency-Key cannot be decrypted.",
                exception);
        }

        return new StoredIdempotencyKey(stored.Fingerprint!, resultJson);
    }
}
