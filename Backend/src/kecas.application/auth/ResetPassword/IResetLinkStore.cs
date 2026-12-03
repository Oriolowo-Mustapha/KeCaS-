namespace kecas.application.auth.ResetPassword;

public interface IResetLinkStore
{
    Task LockUserAsync(Guid userId, CancellationToken cancellationToken);
    Task<bool> WasUsedAsync(string fingerprint, DateTime nowUtc, CancellationToken cancellationToken);
    void RecordUse(string fingerprint, DateTime nowUtc);
}
