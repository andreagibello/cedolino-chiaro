namespace CedolinoChiaro.Application;

// Coordinates are pixels on the decoded page with origin at the top left.
public sealed record PayrollImageWord(string Text, int Left, int Top, int Right, int Bottom);
public sealed record PayrollImageText(int Width, int Height, IReadOnlyList<PayrollImageWord> Words);

public interface IPayrollImageReader
{
    Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken);
}
