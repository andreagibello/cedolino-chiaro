using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace CedolinoChiaro.Application;

public static class DiaryCalendar
{
    public const int ReminderMinutes = 30;

    public static bool IsScheduledShift(ArchivedDiaryDay day) =>
        day.Start is { } start && day.End is { } end && start != end &&
        (end >= start || day.Date != DateOnly.MaxValue);

    public static string Export(Guid archiveId, IEnumerable<ArchivedDiaryDay> days,
        bool includeReminder, DateTimeOffset exportedAt)
    {
        var calendar = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Cedolino Chiaro//Diario presenze//IT\r\n");
        var timestamp = exportedAt.UtcDateTime.ToString("yyyyMMdd'T'HHmmss'Z'", CultureInfo.InvariantCulture);
        foreach (var day in days.Where(IsScheduledShift).OrderBy(day => day.Date).DistinctBy(day => day.Date))
        {
            var start = day.Start!.Value;
            var end = day.End!.Value;
            var endDate = end < start ? day.Date.AddDays(1) : day.Date;
            var identifier = FormattableString.Invariant($"{archiveId:N}/{day.Date:yyyyMMdd}");
            var uid = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(identifier)).AsSpan(0, 16));

            calendar.Append(CultureInfo.InvariantCulture,
                $"BEGIN:VEVENT\r\nUID:{uid}@cedolino-chiaro\r\nDTSTAMP:{timestamp}\r\n" +
                $"DTSTART:{day.Date:yyyyMMdd}T{start:HHmmss}\r\nDTEND:{endDate:yyyyMMdd}T{end:HHmmss}\r\nSUMMARY:Turno di lavoro\r\n");

            if (includeReminder)
                calendar.Append(CultureInfo.InvariantCulture,
                    $"BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Turno di lavoro\r\nTRIGGER:-PT{ReminderMinutes}M\r\nEND:VALARM\r\n");

            calendar.Append("END:VEVENT\r\n");
        }

        return calendar.Append("END:VCALENDAR\r\n").ToString();
    }
}
