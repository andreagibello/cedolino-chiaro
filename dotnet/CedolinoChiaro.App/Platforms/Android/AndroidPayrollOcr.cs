using Android.Graphics;
using Android.Runtime;
using Android.Gms.Extensions;
using CedolinoChiaro.Application;
using Xamarin.Google.MLKit.Vision.Common;
using Xamarin.Google.MLKit.Vision.Text;
using Xamarin.Google.MLKit.Vision.Text.Latin;

namespace CedolinoChiaro.App;

public sealed class AndroidPayrollOcr : IPayrollImageReader
{
    public async Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var bitmap = BitmapFactory.DecodeByteArray(encodedImage, 0, encodedImage.Length);
        if (bitmap is null)
            return null;

        using var recognizer = TextRecognition.GetClient(TextRecognizerOptions.DefaultOptions);
        using var input = InputImage.FromBitmap(bitmap, 0);
        try
        {
            using var task = recognizer.Process(input);
            await task.AsAsync();
            using var result = task.Result?.JavaCast<Xamarin.Google.MLKit.Vision.Text.Text>();
            if (result is null)
                return null;
            cancellationToken.ThrowIfCancellationRequested();

            var words = new List<PayrollImageWord>();
            foreach (var block in result.TextBlocks)
            foreach (var line in block.Lines)
            foreach (var word in line.Elements)
            {
                using var bounds = word.BoundingBox;
                if (bounds is not null)
                    words.Add(new PayrollImageWord(word.Text, bounds.Left, bounds.Top, bounds.Right, bounds.Bottom));
            }

            return new PayrollImageText(bitmap.Width, bitmap.Height, words);
        }
        finally
        {
            recognizer.Close();
        }
    }
}
