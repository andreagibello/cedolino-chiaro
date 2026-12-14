using CedolinoChiaro.Application;
using Foundation;
using ImageIO;
using System.Text.RegularExpressions;
using UIKit;
using Vision;

namespace CedolinoChiaro.App;

public sealed class ApplePayrollOcr : IPayrollImageReader
{
    public Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken) =>
        Task.Run(() => Recognize(encodedImage, cancellationToken), cancellationToken);

    private static PayrollImageText? Recognize(byte[] encodedImage, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var data = NSData.FromArray(encodedImage);
        using var bitmap = UIImage.LoadFromData(data);
        using var image = bitmap?.CGImage;
        if (image is null)
            return null;

        var width = (int)image.Width;
        var height = (int)image.Height;
        using var request = new VNRecognizeTextRequest(null)
        {
            RecognitionLevel = VNRequestTextRecognitionLevel.Accurate,
            RecognitionLanguages = ["it-IT"],
            UsesLanguageCorrection = false
        };
        using var handler = new VNImageRequestHandler(image, CGImagePropertyOrientation.Up, new VNImageOptions());
        var completed = handler.Perform([request], out var error);
        using var nativeError = error;
        if (!completed)
            return null;

        var words = new List<PayrollImageWord>();
        foreach (var observation in request.GetResults<VNRecognizedTextObservation>() ?? [])
        {
            using var ownedObservation = observation;
            cancellationToken.ThrowIfCancellationRequested();

            using var recognized = observation.TopCandidates(1).FirstOrDefault();
            if (recognized is null)
                continue;

            foreach (Match word in Regex.Matches(recognized.String, @"\S+"))
            {
                using var bounds = recognized.GetBoundingBox(new NSRange(word.Index, word.Length), out var boundsError);
                using var nativeBoundsError = boundsError;
                if (bounds is null)
                    continue;

                var box = bounds.BoundingBox;
                var left = (int)Math.Floor(box.X * width);
                var top = (int)Math.Floor((1 - box.Y - box.Height) * height);
                var right = (int)Math.Ceiling((box.X + box.Width) * width);
                var bottom = (int)Math.Ceiling((1 - box.Y) * height);
                if (right > left && bottom > top)
                    words.Add(new PayrollImageWord(word.Value, left, top, right, bottom));
            }
        }

        return new PayrollImageText(width, height, words);
    }
}
