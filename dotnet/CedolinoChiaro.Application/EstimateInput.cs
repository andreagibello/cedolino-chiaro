using System.Globalization;

namespace CedolinoChiaro.Application;

public static class EstimateInput
{
    public static bool TryAmount(string? input, decimal maximum, out decimal amount)
    {
        amount = 0;
        var text = input.AsSpan().Trim();
        if (text.IsEmpty || text.Length > 32)
            return false;

        Span<char> normalized = stackalloc char[text.Length];
        var decimalIndex = -1;
        for (var index = 0; index < text.Length; index++)
        {
            if (text[index] is '.' or ',' or '٫')
            {
                if (decimalIndex >= 0)
                    return false;
                decimalIndex = index;
                normalized[index] = '.';
                continue;
            }

            var digit = CharUnicodeInfo.GetDecimalDigitValue(text[index]);
            if (digit < 0)
                return false;
            normalized[index] = (char)('0' + digit);
        }

        // A separator followed by three digits may be a thousands separator.
        if (decimalIndex >= 0 && text.Length - decimalIndex is < 2 or > 3)
            return false;
        return decimal.TryParse(normalized, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out amount)
            && amount <= maximum;
    }
}
