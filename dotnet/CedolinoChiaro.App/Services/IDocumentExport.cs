namespace CedolinoChiaro.App.Services;

public interface IDocumentExport
{
    Task<bool> SaveAsync(string fileName, string contentType, byte[] contents);
}
