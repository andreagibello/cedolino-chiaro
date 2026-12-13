using CedolinoChiaro.App.Services;
using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Microsoft.Extensions.Logging;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;

namespace CedolinoChiaro.App.ViewModels;

public sealed record ArchiveRow(Guid Id, string Title, string Detail);
public sealed record ReportRow(string Label, string Value);
public sealed record MonthChartRow(string Label, string Amount, double Share, MonthlyNet Month);

public sealed partial class DocumentsViewModel(
    ArchiveImport import, IArchiveStore store, ArchiveReports reports, IPdfPayrollReader pdf,
    IDeviceUnlock device, IReportExport export, ILogger<DocumentsViewModel> log) : ObservableObject
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");
    private PdfReview? review;
    private ArchiveReport? currentReport;

    [ObservableProperty] private string status = "";
    [ObservableProperty] private string backupPassword = "";
    [ObservableProperty] private string previewText = "";
    [ObservableProperty] private bool hasPreviewDetails;
    [ObservableProperty] private bool showPreviewDetails;
    [ObservableProperty] private IReadOnlyList<ReportRow> previewDetails = [];
    [ObservableProperty] private bool isBusy;
    [ObservableProperty] private bool canSavePreview;
    [ObservableProperty] private bool hasReport;
    [ObservableProperty] private ArchiveRow? selectedArchive;
    [ObservableProperty] private IReadOnlyList<ArchiveRow> archives = [];
    [ObservableProperty] private IReadOnlyList<MonthChartRow> monthlyRows = [];
    [ObservableProperty] private MonthChartRow? selectedMonth;
    [ObservableProperty] private string comparison = "";
    [ObservableProperty] private IReadOnlyList<ReportRow> annualRows = [];

    [RelayCommand]
    private Task ReadPdfAsync() => ExecuteAsync("pdf_preview", async () =>
    {
        ClearPreview();
        var result = await FilePicker.Default.PickAsync(new PickOptions
        {
            PickerTitle = "Scegli un cedolino PDF",
            FileTypes = FilePickerFileType.Pdf
        });
        if (result is null)
            return;

        await using var stream = await result.OpenReadAsync();
        review = await pdf.ReadAsync(stream, default);
        if (review.RecognizedCount == 0)
        {
            Status = review.PagesWithoutText > 0
                ? "Il PDF contiene pagine senza testo. Per questa scansione usa l’OCR di Cedolino Chiaro 1.12."
                : "Non ho riconosciuto un cedolino in questo PDF.";
            return;
        }

        PreviewText = string.Join("\n\n", review.Documents.EnumerateArray().Select(DescribeDocument));
        PreviewDetails = review.Documents.EnumerateArray().SelectMany(document =>
            PayrollDetails.Read(document).Select(detail => new ReportRow(
                document.GetProperty("periodo").GetString() + " · " + detail.Name,
                detail.IsHours ? detail.Amount.ToString("N2", Italian) + " ore" : detail.Amount.ToString("C", Italian))))
            .ToArray();
        HasPreviewDetails = PreviewDetails.Count > 0;
        if (review.PagesWithoutText > 0)
            Status = $"{review.PagesWithoutText} pagine senza testo da controllare nell’app precedente.";
        else if (review.OcrPages > 0)
            Status = "Testo ricavato da scansione. Confronta gli importi con il PDF prima di salvare.";
        CanSavePreview = review.PagesWithoutText == 0 && review.Documents.EnumerateArray().All(
            d => d.GetProperty("chiave").ValueKind == JsonValueKind.Number &&
                d.GetProperty("nettoDichiarato").ValueKind == JsonValueKind.Number);
    });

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
            Status = result == ArchiveImportStatus.Imported ? "Cedolini salvati nell’archivio." : "Cedolini già presenti.";
            ClearPreview();
            await LoadRowsAsync();
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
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
        var result = await FilePicker.Default.PickAsync(new PickOptions { PickerTitle = "Scegli il backup .cedolino" });
        if (result is null || !await ConfirmAsync())
            return;

        await using var stream = await result.OpenReadAsync();
        var imported = await import.ImportAsync(stream, password);
        Status = imported == ArchiveImportStatus.Imported ? "Backup importato." : "Questo backup è già presente.";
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
    private Task ShowReportAsync() => ExecuteAsync("report_read", async () =>
    {
        if (SelectedArchive is not { } selected || !await ConfirmAsync())
            return;

        currentReport = await reports.ReadAsync(selected.Id);
        var largest = currentReport.Months.Select(m => Math.Abs(m.DeclaredNet)).DefaultIfEmpty().Max();
        MonthlyRows = currentReport.Months.Select(m => new MonthChartRow(
            new DateTime(m.Year, m.Month, 1).ToString("MMM yyyy", Italian) + " · " + m.DocumentType,
            m.DeclaredNet.ToString("C", Italian), largest == 0 ? 0 : (double)(Math.Abs(m.DeclaredNet) / largest), m))
            .ToArray();
        SelectedMonth = MonthlyRows.FirstOrDefault();
        AnnualRows = currentReport.Years.Select(y => new ReportRow(
            $"{y.Year} · {y.DocumentType} · {y.Months} mesi", y.DeclaredNet.ToString("C", Italian))).ToArray();
        HasReport = true;
        if (currentReport.DocumentsWithoutVerifiedPeriodOrNet > 0)
            Status = $"{currentReport.DocumentsWithoutVerifiedPeriodOrNet} documenti fuori dal riepilogo per periodo o netto mancante.";
    });

    [RelayCommand]
    private Task ExportReportAsync() => ExecuteAsync("report_export", async () =>
    {
        if (currentReport is { } report && await ConfirmAsync())
            Status = await export.SaveCsvAsync(report.ToCsv()) ? "Riepilogo CSV salvato." : "Esportazione annullata.";
    });

    partial void OnSelectedMonthChanged(MonthChartRow? selected)
    {
        Comparison = selected is null ? "" : currentReport?.ComparePreviousMonth(selected.Month) is { } difference
            ? $"Variazione rispetto al mese precedente: {difference.ToString("+0.00 €;-0.00 €;0,00 €", Italian)}"
            : "Mese precedente non presente per questo tipo di documento.";
    }

    public void Clear()
    {
        Status = "";
        BackupPassword = "";
        ClearPreview();
        Archives = [];
        SelectedArchive = null;
        MonthlyRows = [];
        SelectedMonth = null;
        AnnualRows = [];
        HasReport = false;
        currentReport = null;
    }

    private void ClearPreview()
    {
        review = null;
        PreviewText = "";
        PreviewDetails = [];
        HasPreviewDetails = false;
        ShowPreviewDetails = false;
        CanSavePreview = false;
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
