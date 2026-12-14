using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class DiaryCalendarTests
{
    [Fact]
    public void ExportsOvernightShiftsWithOptionalRemindersAndWithoutPersonalNotes()
    {
        var date = new DateOnly(2026, 12, 31);
        var shift = new ArchivedDiaryDay(date, "P", new TimeOnly(22, 30), new TimeOnly(5, 0), 30, 2, "Nota privata");
        var leave = new ArchivedDiaryDay(date.AddDays(-1), "M", null, null, null, null, null);
        var archive = Guid.NewGuid();
        var stamp = new DateTimeOffset(2026, 12, 14, 14, 22, 13, TimeSpan.FromHours(1));

        var calendar = DiaryCalendar.Export(archive, [shift, leave, shift], true, stamp);
        Assert.StartsWith("BEGIN:VCALENDAR\r\n", calendar);
        Assert.EndsWith("END:VCALENDAR\r\n", calendar);
        Assert.Contains("DTSTAMP:20261214T132213Z\r\n", calendar);
        Assert.Contains("DTSTART:20261231T223000\r\nDTEND:20270101T050000\r\n", calendar);
        Assert.Contains("TRIGGER:-PT30M\r\n", calendar);
        Assert.DoesNotContain("Nota privata", calendar);
        Assert.DoesNotContain("DTSTART:20261230", calendar);
        Assert.Single(calendar.Split("\r\n"), line => line == "BEGIN:VEVENT");

        var withoutAlarm = DiaryCalendar.Export(archive, [shift], false, stamp.AddDays(1));
        Assert.DoesNotContain("BEGIN:VALARM", withoutAlarm);
        var id = Assert.Single(calendar.Split("\r\n"), line => line.StartsWith("UID:", StringComparison.Ordinal));
        Assert.Contains(id, withoutAlarm);
    }
}
