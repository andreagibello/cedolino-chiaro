using CedolinoChiaro.App.Services;
using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Microsoft.Extensions.Logging;
using Microsoft.Maui.Accessibility;
using Microsoft.Maui.Media;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace CedolinoChiaro.App.ViewModels;

public sealed record ArchiveRow(Guid Id, string Title, string Detail);
public sealed record PdfPeriodRow(int Index, string Title);
public sealed record ArchivedPayrollRow(string Title, ArchivedPayroll Document);
public sealed record DiaryMonthRow(DateOnly Period, string Title, IReadOnlyList<ReportRow> Days, string WorkedTime);
public sealed record DiaryKindRow(string Code, string Title);
public sealed record ReportRow(string Label, string Value);
public sealed record MonthChartRow(string Label, string Amount, double Share, MonthlyNet Month);
public sealed record AnnualReportRow(string Label, string Amount, AnnualNet Year);

public sealed partial class DocumentsViewModel(
    ArchiveImport import, IArchiveStore store, ArchiveReports reports, ArchiveContentsReader contentsReader, IPdfPayrollReader pdf,
    IArchiveDiary diary, IDeviceUnlock device, IDocumentExport export, ArchiveExport archiveExport,
    PresentationPreferences presentation, ILogger<DocumentsViewModel> log) : ObservableObject
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");
    private PdfReview? review;
    private ArchiveReport? currentReport;
    private IReadOnlyList<ArchivedDiaryDay> loadedDiary = [];
    public PresentationPreferences Presentation { get; } = presentation;

    [ObservableProperty] private string status = "";
    [ObservableProperty] private string backupPassword = "";
    [ObservableProperty] private string exportPassword = "";
    [ObservableProperty] private string confirmExportPassword = "";
    [ObservableProperty] private string previewText = "";
    [ObservableProperty] private bool hasPreviewDetails;
    [ObservableProperty] private bool showPreviewDetails;
    [ObservableProperty] private IReadOnlyList<ReportRow> previewDetails = [];
    [ObservableProperty] private bool isBusy;
    [ObservableProperty] private bool canCorrectPeriod;
    [ObservableProperty] private IReadOnlyList<PdfPeriodRow> pdfPeriods = [];
    [ObservableProperty] private PdfPeriodRow? selectedPdfPeriod;
    [ObservableProperty] private int pdfMonthIndex = -1;
    [ObservableProperty] private string pdfYear = "";
    private string monthLanguage = presentation.SelectedLanguage.Code;
    private CultureInfo DisplayCulture => InterfaceText.FindLanguage(monthLanguage).DateCulture;
    public string[] MonthNames => DisplayCulture.DateTimeFormat.MonthNames.Take(12).ToArray();

    public void RefreshLanguage()
    {
        var language = Presentation.SelectedLanguage.Code;
        if (monthLanguage == language)
            return;
        monthLanguage = language;
        OnPropertyChanged(nameof(MonthNames));
        var selectedKind = SelectedDiaryKind?.Code ?? "";
        diaryKinds = BuildDiaryKinds(Presentation);
        OnPropertyChanged(nameof(DiaryKinds));
        SelectedDiaryKind = diaryKinds.FirstOrDefault(kind => kind.Code == selectedKind);
        SelectedNuviTopic = null;
        nuviTopics = NuviPayroll.GetTopics(Presentation.SelectedLanguage);
        OnPropertyChanged(nameof(NuviTopics));
    }
    [ObservableProperty] private bool canSavePreview;
    [ObservableProperty] private bool canImportAttendance;
    [ObservableProperty] private bool hasReport;
    [ObservableProperty] private ArchiveRow? selectedArchive;
    [ObservableProperty] private IReadOnlyList<ArchiveRow> archives = [];
    [ObservableProperty] private bool hasArchiveContents;
    [ObservableProperty] private IReadOnlyList<ArchivedPayrollRow> archivedDocuments = [];
    [ObservableProperty] private IReadOnlyList<ArchivedPayrollRow> filteredArchivedDocuments = [];
    [ObservableProperty] private string payrollQuery = "";
    [ObservableProperty] private bool noPayrollMatch;
    [ObservableProperty] private string selectedPayrollPeriod = "";
    [ObservableProperty] private string selectedPayrollNet = "";
    [ObservableProperty] private ArchivedPayrollRow? selectedDocument;
    [ObservableProperty] private IReadOnlyList<ReportRow> archivedDetails = [];
    [ObservableProperty] private string archivedWarnings = "";
    [ObservableProperty] private NuviTopic? selectedNuviTopic;
    [ObservableProperty] private string nuviAnswer = "";
    [ObservableProperty] private bool hasSelectedPayroll;
    private IReadOnlyList<NuviTopic> nuviTopics = NuviPayroll.GetTopics(presentation.SelectedLanguage);
    public IReadOnlyList<NuviTopic> NuviTopics => nuviTopics;
    [ObservableProperty] private IReadOnlyList<DiaryMonthRow> diaryMonths = [];
    [ObservableProperty] private DiaryMonthRow? selectedDiaryMonth;
    [ObservableProperty] private IReadOnlyList<ReportRow> diaryDays = [];
    [ObservableProperty] private DateTime? diaryDate = DateTime.Today;
    [ObservableProperty] private string diaryNote = "";
    [ObservableProperty] private DiaryKindRow? selectedDiaryKind;
    [ObservableProperty] private string attendanceStart = "";
    [ObservableProperty] private string attendanceEnd = "";
    [ObservableProperty] private string attendanceBreak = "";
    [ObservableProperty] private string attendanceLeaveHours = "";
    [ObservableProperty] private string diaryMonthTotal = "";
    [ObservableProperty] private bool canExportCalendar;
    [ObservableProperty] private bool includeCalendarReminder;

    private static readonly (string Code, string Key)[] DiaryKindKeys =
    [
        ("", "WorkDay"), ("F", "VacationDay"), ("P", "LeaveDay"), ("M", "SickDay"),
        ("I", "InjuryDay"), ("FS", "HolidayDay"), ("R", "RestDay")
    ];
    private DiaryKindRow[] diaryKinds = BuildDiaryKinds(presentation);
    public DiaryKindRow[] DiaryKinds => diaryKinds;

    private static DiaryKindRow[] BuildDiaryKinds(PresentationPreferences settings) =>
        DiaryKindKeys.Select(kind => new DiaryKindRow(kind.Code, settings.Translate(kind.Key))).ToArray();

    public int DiaryNoteLimit => IArchiveDiary.MaximumNoteLength;

    [ObservableProperty] private IReadOnlyList<MonthChartRow> monthlyRows = [];
    [ObservableProperty] private MonthChartRow? selectedMonth;
    [ObservableProperty] private string comparison = "";
    [ObservableProperty] private IReadOnlyList<AnnualReportRow> annualRows = [];
    [ObservableProperty] private AnnualReportRow? selectedAnnualRow;
    [ObservableProperty] private string annualComparison = "";

    public bool CanReadPhoto => pdf.SupportsPhotos;
    public bool CanCapturePhoto => CanReadPhoto && MediaPicker.Default.IsCaptureSupported;

    [RelayCommand]
    private Task ReadPdfAsync() => ExecuteAsync("pdf_preview", async () =>
    {
        ClearPreview();
        var result = await FilePicker.Default.PickAsync(new PickOptions
        {
            PickerTitle = Presentation.Translate("ChoosePdf"),
            FileTypes = FilePickerFileType.Pdf
        });
        if (result is null)
            return;

        await using var stream = await result.OpenReadAsync();
        ShowReadResult(await pdf.ReadAsync(stream, default));
    });

    [RelayCommand]
    private Task PickPhotoAsync() => ReadPhotoAsync(false);

    [RelayCommand]
    private Task CapturePhotoAsync() => ReadPhotoAsync(true);

    private Task ReadPhotoAsync(bool capture) => ExecuteAsync("photo_preview", async () =>
    {
        if (!CanReadPhoto || capture && !CanCapturePhoto)
            return;

        ClearPreview();
        var options = new MediaPickerOptions
        {
            Title = Presentation.Translate("ChoosePhoto"),
            SelectionLimit = 1,
            MaximumWidth = 3500,
            MaximumHeight = 3500,
            RotateImage = true,
            PreserveMetaData = false
        };
        var file = capture
            ? await MediaPicker.Default.CapturePhotoAsync(options)
            : (await MediaPicker.Default.PickPhotosAsync(options)).FirstOrDefault();
        if (file is null)
            return;

        var failure = await UserOperation.RunAsync(log, "photo_ocr", async () =>
        {
            await using var stream = await file.OpenReadAsync();
            ShowReadResult(await pdf.ReadPhotoAsync(stream, default));
        });
        if (failure is not null)
            AskForNewPhoto("ReadPhotoFailed");
    });

    private void ShowReadResult(PdfReview result)
    {
        review = result;
        if (result.NeedsNewPhoto)
        {
            AskForNewPhoto(DescribeReadIssue(result.PayrollReadIssue));
            return;
        }

        if (result.RecognizedCount == 0 && result.AttendanceSheets.Count == 0)
        {
            if (result.PagesWithoutText > 0)
                AskForNewPhoto("UnreadablePdfPages");
            else
                Status = Presentation.Translate("NoRecognizedPdf");
            return;
        }

        RefreshPreview(0);
        if (result.PayrollReadIssue is { } issue)
            AskForNewPhoto(DescribeReadIssue(issue));
        else if (result.PagesWithoutText > 0)
            AskForNewPhoto("UnreadablePdfPages");
        else if (result.OcrPages > 0)
            Status = Presentation.Translate("ReviewRecognized");
        else if (!CanSavePreview)
            Status = "Controlla i periodi, i netti e le date dei cartellini prima di salvare.";
    }

    private static string DescribeReadIssue(string? issue) => issue switch
    {
        "netto" => "MissingNet",
        "totali" => "MissingTotals",
        "quadratura" => "TotalsDontMatch",
        "ricostruzione" => "InferredAmounts",
        _ => "ReadPhotoFailed"
    };

    private void AskForNewPhoto(string reasonKey)
    {
        Status = Presentation.Translate(reasonKey) + " " + Presentation.Translate("RetryPhoto");
        SemanticScreenReader.Default.Announce(Status);
    }

    [RelayCommand]
    private void ApplyPdfPeriod()
    {
        if (IsBusy || review is null || SelectedPdfPeriod is not { } selected)
            return;

        if (PdfMonthIndex is < 0 or >= 12 ||
            !int.TryParse(PdfYear, NumberStyles.None, CultureInfo.InvariantCulture, out var year) ||
            year is < 1900 or > 9999)
        {
            Status = "Seleziona un mese e inserisci un anno a quattro cifre.";
            return;
        }

        var period = new DateOnly(year, PdfMonthIndex + 1, 1);
        review = selected.Index < review.RecognizedCount
            ? review.WithPeriod(selected.Index, period)
            : review.WithAttendancePeriod(selected.Index - review.RecognizedCount, period);
        RefreshPreview(selected.Index);
        if (review.PayrollReadIssue is { } issue)
            AskForNewPhoto(DescribeReadIssue(issue));
        else
            Status = CanSavePreview ? "Periodo aggiornato nell’anteprima."
                : "Periodo aggiornato. Controlla eventuali pagine, giorni o documenti incompleti oppure in conflitto.";
    }

    partial void OnSelectedPdfPeriodChanged(PdfPeriodRow? value)
    {
        var date = value is null || review is not { } preview ? null :
            value.Index < preview.RecognizedCount ? preview.GetPeriod(value.Index)
                : preview.AttendanceSheets[value.Index - preview.RecognizedCount].Period;
        PdfMonthIndex = date is { } period ? period.Month - 1 : -1;
        PdfYear = date?.Year.ToString(CultureInfo.InvariantCulture) ?? "";
    }

    private void RefreshPreview(int selectedIndex)
    {
        if (review is not { } preview)
            return;

        var attendanceSummaries = preview.AttendanceSheets.Select(sheet =>
            $"Cartellino · {FormatPeriod(sheet.Period)} · {sheet.Days.Count} giornate" +
            (sheet.SkippedRows == 0 ? "" : $" · Righe saltate {sheet.SkippedRows}"));
        PreviewText = string.Join("\n\n", preview.Documents.EnumerateArray().Select(DescribeDocument)
            .Concat(attendanceSummaries));

        var language = Presentation.SelectedLanguage;
        PreviewDetails = preview.Documents.EnumerateArray().SelectMany(document =>
            PayrollDetails.Read(document).Select(detail => new ReportRow(
                document.GetProperty("periodo").GetString() + " · " + PayrollDetails.DisplayName(detail, language),
                PayrollDetails.DisplayAmount(detail, language))))
            .Concat(preview.AttendanceSheets.SelectMany(sheet => sheet.Days.Select(row => new ReportRow(
                $"Cartellino · {FormatPeriod(sheet.Period)} · giorno {row.Day}",
                DescribeDiaryDay(row.Attendance, null)))))
            .ToArray();
        HasPreviewDetails = PreviewDetails.Count > 0;
        PdfPeriods = Enumerable.Range(0, preview.RecognizedCount).Select(index => new PdfPeriodRow(index,
            $"Cedolino {index + 1} · {FormatPeriod(preview.GetPeriod(index))}"))
            .Concat(preview.AttendanceSheets.Select((sheet, index) => new PdfPeriodRow(
                preview.RecognizedCount + index, $"Cartellino {index + 1} · {FormatPeriod(sheet.Period)}")))
            .ToArray();
        SelectedPdfPeriod = PdfPeriods[selectedIndex];
        CanCorrectPeriod = true;
        CanSavePreview = preview.CanArchive && preview.PayrollReadIssue is not ("voci" or "netto" or "quadratura");
        CanImportAttendance = preview.CanArchiveAttendance;
    }

    private static string FormatPeriod(DateOnly? period) =>
        period?.ToString("MMMM yyyy", Italian) ?? "periodo da verificare";

    [RelayCommand]
    private Task SavePreviewAsync() => ExecuteAsync("pdf_save", async () =>
    {
        if (!CanSavePreview || review is null)
            return;
        var payload = review.CreateArchivePayload();
        try
        {
            if (!await ConfirmAsync())
                return;
            var result = await store.ImportAsync(payload, default);
            Status = Presentation.Translate(result == ArchiveImportStatus.Imported ? "ArchiveCreatedFromPdf" : "ArchiveAlreadyExists");
            ClearPreview();
            await LoadRowsAsync();
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
    });

    [RelayCommand]
    private Task ImportPreviewAttendanceAsync() => ExecuteAsync("pdf_attendance_save", async () =>
    {
        if (!CanImportAttendance || review is not { } preview)
            return;
        if (SelectedArchive is not { } selected)
        {
            Status = "Apri l’archivio protetto e scegli il diario di destinazione.";
            return;
        }

        if (!await ConfirmAsync() || SelectedArchive != selected)
            return;

        var result = await diary.ImportAttendanceAsync(selected.Id, preview.GetAttendance(), default);
        if (SelectedArchive != selected)
            return;

        if (HasArchiveContents)
        {
            var updated = await contentsReader.ReadAsync(selected.Id);
            if (SelectedArchive != selected)
                return;
            SetDiary(updated.Diary, null);
        }

        if (preview.RecognizedCount == 0)
            ClearPreview();
        else
            CanImportAttendance = false;

        Status = $"Presenze aggiunte {result.Added} · Giornate già registrate conservate {result.Preserved}";
    });

    [RelayCommand]
    private Task StartDiaryAsync() => ExecuteAsync("diary_create", async () =>
    {
        if (!await ConfirmAsync())
            return;

        await store.ImportAsync(ArchiveImport.CreateEmptyDiaryPayload(), default);
        await LoadRowsAsync();
        Status = "Diario vuoto creato. Selezionalo per registrare la prima giornata.";
    });
    [RelayCommand]
    private Task ImportBackupAsync() => ExecuteAsync("backup_import", async () =>
    {
        if (string.IsNullOrEmpty(BackupPassword))
        {
            Status = "Inserisci la password del backup.";
            return;
        }

        var password = BackupPassword;
        BackupPassword = "";
        var result = await FilePicker.Default.PickAsync(new PickOptions { PickerTitle = Presentation.Translate("SelectBackup") });
        if (result is null || !await ConfirmAsync())
            return;

        await using var stream = await result.OpenReadAsync();
        var imported = await import.ImportAsync(stream, password);
        Status = Presentation.Translate(imported == ArchiveImportStatus.Imported ? "BackupImported" : "BackupAlreadyExists");
        await LoadRowsAsync();
    });

    [RelayCommand]
    private Task OpenArchiveAsync() => ExecuteAsync("archive_open", async () =>
    {
        if (await ConfirmAsync())
        {
            await LoadRowsAsync();
            if (Archives.Count == 0)
                Status = "Nessun documento archiviato.";
        }
    });

    [RelayCommand]
    private Task ViewArchiveAsync() => ExecuteAsync("archive_contents", async () =>
    {
        if (SelectedArchive is not { } selected)
        {
            Status = Presentation.Translate("ChooseArchive");
            return;
        }

        if (!await ConfirmAsync() || SelectedArchive != selected)
            return;

        var contents = await contentsReader.ReadAsync(selected.Id);
        if (SelectedArchive != selected)
            return;

        ArchivedDocuments = contents.Documents.Select(document => new ArchivedPayrollRow(
            FormatPayrollPeriod(document), document)).ToArray();
        SetDiary(contents.Diary, null);
        DiaryDate = contents.Diary.FirstOrDefault()?.Date.ToDateTime(TimeOnly.MinValue) ?? DateTime.Today;
        LoadDiaryDate();
        HasArchiveContents = true;
    });

    [RelayCommand]
    private Task ClockInAsync() => RecordClockAsync(entering: true);

    [RelayCommand]
    private Task ClockOutAsync() => RecordClockAsync(entering: false);

    private Task RecordClockAsync(bool entering) => ExecuteAsync("diary_clock", async () =>
    {
        if (!HasArchiveContents || SelectedArchive is not { } selected || !await ConfirmAsync() || SelectedArchive != selected)
            return;

        var result = await diary.RecordClockAsync(selected.Id, DateTime.Now, entering, default);
        if (result.Status == DiaryClockStatus.Recorded)
        {
            var updated = await contentsReader.ReadAsync(selected.Id);
            if (SelectedArchive != selected)
                return;

            SetDiary(updated.Diary, result.Date);
            DiaryDate = result.Date.ToDateTime(TimeOnly.MinValue);
            LoadDiaryDate();
        }
        Status = Presentation.Translate(result.Status switch
        {
            DiaryClockStatus.Recorded => entering ? "ClockInSaved" : "ClockOutSaved",
            DiaryClockStatus.EntryAlreadyExists => "ClockDayOccupied",
            DiaryClockStatus.ShiftAlreadyClosed => "ClockAlreadyClosed",
            DiaryClockStatus.SameMinute => "ClockSameMinute",
            _ => "ClockNeedsEntry"
        });
    });

    [RelayCommand]
    private Task SaveDiaryNoteAsync() => ExecuteAsync("diary_note_save", async () =>
    {
        if (!HasArchiveContents || SelectedArchive is not { } selected || DiaryDate is not { } chosen)
            return;

        var date = DateOnly.FromDateTime(chosen);
        var note = DiaryNote;
        if (!await ConfirmAsync() || SelectedArchive != selected)
            return;

        await diary.SetNoteAsync(selected.Id, date, note, default);
        var updated = await contentsReader.ReadAsync(selected.Id);
        if (SelectedArchive != selected)
            return;

        SetDiary(updated.Diary, date);
        LoadDiaryNote();
        Status = Presentation.Translate(string.IsNullOrWhiteSpace(note) ? "DiaryNoteRemoved" : "DiaryNoteSaved");
    });

    [RelayCommand]
    private Task SaveAttendanceAsync() => ExecuteAsync("diary_attendance_save", async () =>
    {
        if (!HasArchiveContents || SelectedArchive is not { } selected || DiaryDate is not { } chosen)
            return;

        if (SelectedDiaryKind is not { } kind ||
            !TryReadTime(AttendanceStart, out var start) || !TryReadTime(AttendanceEnd, out var end) ||
            !TryReadNumber(AttendanceBreak, int.TryParse, out int? pause) ||
            !TryReadNumber(AttendanceLeaveHours, decimal.TryParse, out decimal? leave))
        {
            Status = "Controlla il tipo di giornata, gli orari (HH:mm), la pausa in minuti e le ore di permesso.";
            return;
        }

        var attendance = new DiaryAttendance(kind.Code, start, end, pause, leave);
        if (attendance.GetValidationError() is { } validationError)
        {
            Status = validationError;
            return;
        }

        var date = DateOnly.FromDateTime(chosen);
        if (!await ConfirmAsync() || SelectedArchive != selected)
            return;

        await diary.SetAttendanceAsync(selected.Id, date, attendance, default);
        var updated = await contentsReader.ReadAsync(selected.Id);
        if (SelectedArchive != selected)
            return;

        SetDiary(updated.Diary, date);
        Status = Presentation.Translate("AttendanceSaved");
    });

    private static bool TryReadTime(string? text, out TimeOnly? value)
    {
        value = null;
        if (string.IsNullOrWhiteSpace(text))
            return true;
        if (!TimeOnly.TryParseExact(text.Trim(), ["H:mm", "HH:mm"], Italian, DateTimeStyles.None, out var time))
            return false;
        value = time;
        return true;
    }

    private static bool TryReadNumber<T>(string? text, TryRead<T> parse, out T? value) where T : struct
    {
        value = null;
        if (string.IsNullOrWhiteSpace(text))
            return true;
        if (!parse(text.Trim(), NumberStyles.AllowDecimalPoint, Italian, out var number))
            return false;
        value = number;
        return true;
    }

    private delegate bool TryRead<T>(string text, NumberStyles styles, IFormatProvider provider, out T result);

    private void SetDiary(IReadOnlyList<ArchivedDiaryDay> days, DateOnly? preferredDate)
    {
        loadedDiary = days;
        DiaryMonths = days.GroupBy(day => new DateOnly(day.Date.Year, day.Date.Month, 1))
            .Select(month => new DiaryMonthRow(month.Key, month.Key.ToString("MMMM yyyy", DisplayCulture),
                month.Select(day => new ReportRow(day.Date.ToString("ddd d", DisplayCulture), DescribeDiaryDay(day))).ToArray(),
                FormatDuration(TimeSpan.FromTicks(month.Sum(day => day.Attendance.WorkedTime.Ticks)))))
            .ToArray();
        SelectedDiaryMonth = preferredDate is { } date
            ? DiaryMonths.FirstOrDefault(month => month.Period.Year == date.Year && month.Period.Month == date.Month)
                ?? DiaryMonths.FirstOrDefault()
            : DiaryMonths.FirstOrDefault();
    }

    partial void OnDiaryDateChanged(DateTime? value) => LoadDiaryDate();

    private void LoadDiaryDate()
    {
        var entry = DiaryDate is { } date
            ? loadedDiary.FirstOrDefault(day => day.Date == DateOnly.FromDateTime(date)) : null;
        SelectedDiaryKind = DiaryKinds.FirstOrDefault(kind => kind.Code == (entry?.Kind ?? ""));
        AttendanceStart = entry?.Start?.ToString("HH:mm", Italian) ?? "";
        AttendanceEnd = entry?.End?.ToString("HH:mm", Italian) ?? "";
        AttendanceBreak = entry?.BreakMinutes?.ToString(Italian) ?? "";
        AttendanceLeaveHours = entry?.LeaveHours?.ToString("0.##", Italian) ?? "";
        LoadDiaryNote();
    }

    private void LoadDiaryNote() => DiaryNote = DiaryDate is { } date
        ? loadedDiary.FirstOrDefault(day => day.Date == DateOnly.FromDateTime(date))?.Note ?? "" : "";

    partial void OnSelectedDocumentChanged(ArchivedPayrollRow? value)
    {
        var language = Presentation.SelectedLanguage;
        ArchivedDetails = value?.Document.Details.Select(detail => new ReportRow(
            PayrollDetails.DisplayName(detail, language), PayrollDetails.DisplayAmount(detail, language)))
            .Concat(value.Document.LineItems.Select(line => new ReportRow(line.Description, line.Amount.ToString("C", Italian))))
            .ToArray() ?? [];
        ArchivedWarnings = value is null ? "" : string.Join("\n", value.Document.Warnings);
        SelectedPayrollPeriod = value?.Title ?? "";
        SelectedPayrollNet = value?.Document.DeclaredNet?.ToString("C", Italian) ?? Presentation.Translate("NetUnavailable");
        HasSelectedPayroll = value is not null;
        SelectedNuviTopic = null;
        NuviAnswer = "";
    }

    partial void OnPayrollQueryChanged(string value) => FilterArchivedDocuments();

    partial void OnArchivedDocumentsChanged(IReadOnlyList<ArchivedPayrollRow> value) => FilterArchivedDocuments();

    private void FilterArchivedDocuments()
    {
        var query = PayrollQuery?.Trim() ?? "";
        var matches = query.Length == 0 ? ArchivedDocuments : ArchivedDocuments.Where(row =>
            Matches(row.Title) || row.Document.LineItems.Any(line => Matches(line.Description)))
            .ToArray();
        var previous = SelectedDocument;
        FilteredArchivedDocuments = matches;
        SelectedDocument = previous is not null && matches.Contains(previous) ? previous : matches.FirstOrDefault();
        NoPayrollMatch = query.Length > 0 && matches.Count == 0;

        bool Matches(string text) => DisplayCulture.CompareInfo.IndexOf(text, query,
            CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) >= 0;
    }

    private string FormatPayrollPeriod(ArchivedPayroll document) =>
        $"{TranslateDocumentType(document.Type)} · {document.Period?.ToString("MMMM yyyy", DisplayCulture) ?? Presentation.Translate("PeriodUnavailable")}";

    partial void OnSelectedNuviTopicChanged(NuviTopic? value) => NuviAnswer =
        value is { } topic && SelectedDocument is { } row
            ? NuviPayroll.Explain(topic, row.Document, Presentation.SelectedLanguage) : "";

    partial void OnSelectedDiaryMonthChanged(DiaryMonthRow? value)
    {
        DiaryDays = value?.Days ?? [];
        DiaryMonthTotal = value is null ? "" : Presentation.Translate("RecordedHours") + " · " + value.WorkedTime;
        CanExportCalendar = value is not null && GetDiaryMonth(value.Period).Any(DiaryCalendar.IsScheduledShift);
    }

    private IEnumerable<ArchivedDiaryDay> GetDiaryMonth(DateOnly period) =>
        loadedDiary.Where(day => day.Date.Year == period.Year && day.Date.Month == period.Month);

    [RelayCommand]
    private Task ExportDiaryCalendarAsync() => ExecuteAsync("diary_calendar_export", async () =>
    {
        if (!CanExportCalendar || SelectedArchive is not { } selected || SelectedDiaryMonth is not { } month)
            return;

        if (!await ConfirmAsync() || SelectedArchive != selected || SelectedDiaryMonth != month)
            return;

        var calendar = DiaryCalendar.Export(selected.Id, GetDiaryMonth(month.Period), IncludeCalendarReminder, DateTimeOffset.UtcNow);
        var saved = await export.SaveAsync(
            FormattableString.Invariant($"turni-{month.Period:yyyy-MM}.ics"), "text/calendar", Encoding.UTF8.GetBytes(calendar));
        Status = Presentation.Translate(saved ? "CalendarSaved" : "ExportCancelled");
    });

    private static string FormatDuration(TimeSpan value) =>
        $"{(int)value.TotalHours} h {value.Minutes:00} min";

    partial void OnSelectedArchiveChanged(ArchiveRow? value)
    {
        HasArchiveContents = false;
        ExportPassword = "";
        ConfirmExportPassword = "";
        SelectedDocument = null;
        SelectedDiaryMonth = null;
        ArchivedDocuments = [];
        PayrollQuery = "";
        DiaryMonths = [];
        IncludeCalendarReminder = false;
        loadedDiary = [];
        DiaryDate = DateTime.Today;
        LoadDiaryDate();
        MonthlyRows = [];
        SelectedMonth = null;
        AnnualRows = [];
        SelectedAnnualRow = null;
        HasReport = false;
        currentReport = null;
    }

    private string DescribeDiaryDay(ArchivedDiaryDay day) => DescribeDiaryDay(day.Attendance, day.Note);

    private string DescribeDiaryDay(DiaryAttendance day, string? note)
    {
        var parts = new List<string>();
        if (!string.IsNullOrEmpty(day.Kind) && DiaryKinds.FirstOrDefault(kind => kind.Code == day.Kind) is { } kind)
            parts.Add(kind.Title);
        if (day.Start is { } start)
            parts.Add($"{Presentation.Translate("ClockIn")} {start:HH:mm}");
        if (day.End is { } end)
            parts.Add($"{Presentation.Translate("ClockOut")} {end:HH:mm}");
        if (day.BreakMinutes is { } pause)
            parts.Add($"{Presentation.Translate("Break")} {pause} min");
        if (day.LeaveHours is { } hours)
            parts.Add($"{Presentation.Translate("AttendanceLeave")} {hours.ToString("0.##", DisplayCulture)}");
        if (day.WorkedTime > TimeSpan.Zero)
            parts.Add(FormatDuration(day.WorkedTime));
        if (!string.IsNullOrWhiteSpace(note))
            parts.Add(note);
        return parts.Count == 0 ? Presentation.Translate("NoRecordedHours") : string.Join(" · ", parts);
    }

    private string TranslateDocumentType(string type) => Presentation.Translate(type switch
    {
        "Busta paga" => "PayslipType",
        "Pensione" => "PensionType",
        _ => "OtherDocumentType"
    });

    [RelayCommand]
    private Task ShowReportAsync() => ExecuteAsync("report_read", async () =>
    {
        if (SelectedArchive is not { } selected)
        {
            Status = Presentation.Translate("ChooseArchive");
            return;
        }

        if (!await ConfirmAsync())
            return;

        var report = await reports.ReadAsync(selected.Id);
        if (SelectedArchive != selected)
            return;
        currentReport = report;
        var largest = currentReport.Months.Select(m => Math.Abs(m.DeclaredNet)).DefaultIfEmpty().Max();
        MonthlyRows = currentReport.Months.Select(m => new MonthChartRow(
            new DateTime(m.Year, m.Month, 1).ToString("MMM yyyy", DisplayCulture) + " · " + TranslateDocumentType(m.DocumentType),
            m.DeclaredNet.ToString("C", Italian), largest == 0 ? 0 : (double)(Math.Abs(m.DeclaredNet) / largest), m))
            .ToArray();
        SelectedMonth = MonthlyRows.FirstOrDefault();
        AnnualRows = currentReport.Years.Select(y => new AnnualReportRow(
            $"{y.Year} · {TranslateDocumentType(y.DocumentType)} · {Presentation.Translate("ReportMonths")} {y.Months}",
            y.DeclaredNet.ToString("C", Italian), y)).ToArray();
        SelectedAnnualRow = AnnualRows.FirstOrDefault();
        HasReport = true;
        if (currentReport.DocumentsWithoutVerifiedPeriodOrNet > 0)
            Status = string.Format(DisplayCulture, Presentation.Translate("ReportOmitted"), currentReport.DocumentsWithoutVerifiedPeriodOrNet);
    });

    [RelayCommand]
    private Task ExportReportAsync() => ExecuteAsync("report_export", async () =>
    {
        if (currentReport is { } report && await ConfirmAsync())
        {
            var saved = await export.SaveAsync("cedolino-chiaro-riepilogo.csv", "text/csv",
                Encoding.UTF8.GetBytes("\uFEFF" + report.ToCsv()));
            Status = Presentation.Translate(saved ? "CsvSaved" : "ExportCancelled");
        }
    });

    [RelayCommand]
    private Task ExportBackupAsync() => ExecuteAsync("backup_export", async () =>
    {
        if (SelectedArchive is not { } selected)
        {
            Status = Presentation.Translate("ChooseArchive");
            return;
        }

        if (ExportPassword is not { Length: >= ArchiveExport.MinimumPasswordLength } password ||
            password != ConfirmExportPassword)
        {
            Status = "Inserisci e ripeti una password di almeno 8 caratteri.";
            return;
        }

        ExportPassword = "";
        ConfirmExportPassword = "";
        if (!await ConfirmAsync() || SelectedArchive != selected)
            return;

        var bytes = await archiveExport.ExportAsync(selected.Id, password);
        if (SelectedArchive != selected)
            return;

        var saved = await export.SaveAsync("cedolino-chiaro-backup.cedolino", "application/octet-stream", bytes);
        Status = Presentation.Translate(saved ? "EncryptedBackupSaved" : "ExportCancelled");
    });

    partial void OnSelectedMonthChanged(MonthChartRow? value)
    {
        Comparison = value is null ? "" : currentReport?.ComparePreviousMonth(value.Month) is { } difference
            ? $"{Presentation.Translate("PreviousMonthDifference")} · {FormatDifference(difference)}"
            : Presentation.Translate("PreviousMonthUnavailable");
    }

    partial void OnSelectedAnnualRowChanged(AnnualReportRow? value)
    {
        if (value is null)
        {
            AnnualComparison = "";
            return;
        }

        var previousYear = value.Year.Year - 1;
        if (currentReport?.ComparePreviousYear(value.Year) is not { } pair)
        {
            AnnualComparison = string.Format(DisplayCulture, Presentation.Translate("PreviousYearUnavailable"), previousYear);
            return;
        }

        var months = $"{Presentation.Translate("MatchingMonths")} {pair.MatchingMonths}";
        AnnualComparison =
            $"{months} · {value.Year.Year} {pair.CurrentNet.ToString("C", Italian)} · {previousYear} {pair.PreviousNet.ToString("C", Italian)}\n" +
            $"{Presentation.Translate("ReportDifference")} {FormatDifference(pair.Difference)}";
    }

    private static string FormatDifference(decimal difference) => difference.ToString("+0.00 €;-0.00 €;0.00 €", Italian);

    public void Clear()
    {
        Status = "";
        BackupPassword = "";
        ExportPassword = "";
        ConfirmExportPassword = "";
        ClearPreview();
        Archives = [];
        SelectedArchive = null;
    }

    private void ClearPreview()
    {
        review = null;
        CanCorrectPeriod = false;
        SelectedPdfPeriod = null;
        PdfPeriods = [];
        PreviewText = "";
        PreviewDetails = [];
        HasPreviewDetails = false;
        ShowPreviewDetails = false;
        CanSavePreview = false;
        CanImportAttendance = false;
    }

    private async Task<bool> ConfirmAsync()
    {
        if (await device.ConfirmAsync())
            return true;
        Status = "Archivio bloccato. Per aprirlo usa un dispositivo compatibile con biometria o blocco schermo.";
        return false;
    }

    private async Task LoadRowsAsync()
    {
        var rows = await store.ListAsync(default);
        Archives = rows.Select((row, index) => new ArchiveRow(row.Id, $"Archivio {rows.Count - index}",
            $"{row.Documents} documenti · {row.DiaryEntries} note")).ToArray();
    }

    private async Task ExecuteAsync(string operation, Func<Task> action)
    {
        if (IsBusy)
            return;

        IsBusy = true;
        Status = "";
        try
        {
            var error = await UserOperation.RunAsync(log, operation, action);
            if (error is not null)
                Status = error;
        }
        finally
        {
            IsBusy = false;
        }
    }

    private static string DescribeDocument(JsonElement document)
    {
        var period = document.GetProperty("periodo").GetString();
        var type = document.GetProperty("tipoDoc").GetString() == "busta" ? "Busta paga" : "Pensione";
        var value = document.GetProperty("nettoDichiarato");
        var amount = value.ValueKind == JsonValueKind.Number
            ? (value.GetInt64() / 100m).ToString("C", Italian)
            : "da verificare";
        var mismatch = !document.GetProperty("quadraturaOk").GetBoolean()
            ? "\nLe voci lette e il netto indicato differiscono. Controlla il cedolino."
            : "";
        var warnings = document.GetProperty("avvisi").EnumerateArray().Select(warning => warning.GetString())
            .Where(warning => !string.IsNullOrWhiteSpace(warning)).ToArray();
        var note = warnings.Length == 0 ? "" : "\n" + string.Join("\n", warnings);
        return $"{type} · {period}\nNetto dichiarato {amount}{mismatch}{note}";
    }
}
