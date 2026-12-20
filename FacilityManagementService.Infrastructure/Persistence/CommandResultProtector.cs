using System.Buffers.Text;
using System.Diagnostics.CodeAnalysis;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Encrypts command results before they are stored for <c>Idempotency-Key</c> replay, so a
/// result that carries a secret, such as a raw invitation token (ADR-0015), is never readable
/// from the database or its backups (ADR-0019).
/// </summary>
/// <remarks>
/// AES-256-GCM with a random 96-bit nonce. The marker's <c>(Scope, Key)</c> is the associated
/// data, so a stored result only decrypts on its own row. The output is
/// <c>{keyId}.{nonce}.{ciphertext and tag}</c>, base64url-encoded, so results stored under a
/// previous key stay readable while that key is still configured.
/// </remarks>
internal sealed class CommandResultProtector
{
    public const int KeySizeInBytes = 32;

    private const int NonceSizeInBytes = 12;
    private const int TagSizeInBytes = 16;

    private readonly string _currentKeyId;
    private readonly Dictionary<string, byte[]> _keys;

    public CommandResultProtector(IOptions<CommandResultProtectionOptions> options)
    {
        var value = options.Value;

        _keys = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        foreach (var (id, key) in value.Keys)
        {
            _keys[id] = TryDecodeKey(key, out var bytes)
                ? bytes
                : throw new InvalidOperationException(
                    $"{CommandResultProtectionOptions.SectionName}:Keys:{id} is not a valid key.");
        }

        _currentKeyId = _keys.Keys.FirstOrDefault(
                id => string.Equals(id, value.CurrentKeyId, StringComparison.OrdinalIgnoreCase))
            ?? throw new InvalidOperationException(
                $"{CommandResultProtectionOptions.SectionName}:CurrentKeyId has no configured key.");
    }

    public string Protect(string scope, string key, string result)
    {
        var plaintext = Encoding.UTF8.GetBytes(result);
        var nonce = RandomNumberGenerator.GetBytes(NonceSizeInBytes);
        var sealedBytes = new byte[plaintext.Length + TagSizeInBytes];

        using (var aes = new AesGcm(_keys[_currentKeyId], TagSizeInBytes))
        {
            aes.Encrypt(
                nonce,
                plaintext,
                sealedBytes.AsSpan(0, plaintext.Length),
                sealedBytes.AsSpan(plaintext.Length),
                AssociatedData(scope, key));
        }

        return $"{_currentKeyId}.{Base64Url.EncodeToString(nonce)}.{Base64Url.EncodeToString(sealedBytes)}";
    }

    /// <exception cref="CryptographicException">
    /// The value is malformed, its key is no longer configured, or it was not stored for
    /// <paramref name="scope"/> and <paramref name="key"/>.
    /// </exception>
    public string Unprotect(string scope, string key, string protectedResult)
    {
        var parts = protectedResult.Split('.');

        if (parts.Length != 3)
        {
            throw new CryptographicException("The stored command result is not in the protected format.");
        }

        if (!_keys.TryGetValue(parts[0], out var keyBytes))
        {
            throw new CryptographicException(
                $"The stored command result was encrypted with key '{parts[0]}', which is not in " +
                $"{CommandResultProtectionOptions.SectionName}:Keys.");
        }

        byte[] nonce;
        byte[] sealedBytes;
        try
        {
            nonce = Base64Url.DecodeFromChars(parts[1]);
            sealedBytes = Base64Url.DecodeFromChars(parts[2]);
        }
        catch (FormatException exception)
        {
            throw new CryptographicException("The stored command result is not valid base64url.", exception);
        }

        if (nonce.Length != NonceSizeInBytes || sealedBytes.Length < TagSizeInBytes)
        {
            throw new CryptographicException("The stored command result is not in the protected format.");
        }

        var ciphertextLength = sealedBytes.Length - TagSizeInBytes;
        var plaintext = new byte[ciphertextLength];

        using (var aes = new AesGcm(keyBytes, TagSizeInBytes))
        {
            aes.Decrypt(
                nonce,
                sealedBytes.AsSpan(0, ciphertextLength),
                sealedBytes.AsSpan(ciphertextLength),
                plaintext,
                AssociatedData(scope, key));
        }

        return Encoding.UTF8.GetString(plaintext);
    }

    internal static bool TryDecodeKey(string? value, [NotNullWhen(true)] out byte[]? key)
    {
        key = null;

        if (string.IsNullOrWhiteSpace(value))
        {
            return false;
        }

        var buffer = new byte[KeySizeInBytes + 1];
        if (!Convert.TryFromBase64String(value, buffer, out var written) || written != KeySizeInBytes)
        {
            return false;
        }

        key = buffer[..KeySizeInBytes];
        return true;
    }

    private static byte[] AssociatedData(string scope, string key) =>
        Encoding.UTF8.GetBytes($"{scope}\n{key}");
}
