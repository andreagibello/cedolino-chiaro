using CedolinoChiaro.App.Services;

namespace CedolinoChiaro.App;

public sealed class PlatformDocumentExport : IDocumentExport
{
    public Task<bool> SaveAsync(string fileName, string contentType, byte[] contents) =>
        Platform.CurrentActivity is MainActivity activity ? activity.SaveDocumentAsync(fileName, contentType, contents) : Task.FromResult(false);
}
