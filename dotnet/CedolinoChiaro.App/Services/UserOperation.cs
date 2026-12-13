using Microsoft.Extensions.Logging;
using System.Security.Cryptography;
using System.Text.Json;

namespace CedolinoChiaro.App.Services;

internal static class UserOperation
{
    public static async Task<string?> RunAsync(ILogger log, string operation, Func<Task> action)
    {
        try
        {
            await action();
            return null;
        }
        catch (OperationCanceledException)
        {
            return "Operazione annullata.";
        }
        catch (Exception exception)
        {
            log.LogWarning(new EventId(100, "UserOperationFailed"),
                "Operazione {Operation} interrotta. Tipo {FailureType}", operation, exception.GetType().Name);
            return exception switch
            {
                AuthenticationTagMismatchException => "Password errata o backup danneggiato.",
                CryptographicException => "Non riesco ad aprire l’archivio protetto.",
                InvalidDataException or JsonException => "Il documento è incompleto, troppo grande o in un formato non supportato.",
                UnauthorizedAccessException => "Il sistema ha negato l’accesso al file.",
                _ => "Non riesco a completare questa operazione. Riprova."
            };
        }
    }
}
