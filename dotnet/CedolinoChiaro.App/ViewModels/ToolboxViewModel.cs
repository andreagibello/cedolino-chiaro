using CedolinoChiaro.App.Services;
using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using CommunityToolkit.Mvvm.ComponentModel;
using System.Globalization;
using CommunityToolkit.Mvvm.Input;
using Microsoft.Extensions.Logging;

namespace CedolinoChiaro.App.ViewModels;

public sealed record ToolboxArchive(Guid Id, string Title);

public sealed partial class ToolboxViewModel(PresentationPreferences presentation, IDocumentExport export,
    IDeviceUnlock device, IArchiveStore store, ArchiveContentsReader contentsReader, ITaxCertificateReader certificateReader,
    ILogger<ToolboxViewModel> logger) : ObservableObject
{
    [ObservableProperty] private string query = "";
    [ObservableProperty] private IReadOnlyList<GlossaryEntry> glossary = [];
    [ObservableProperty] private string answer = "";
    [ObservableProperty] private string payslipItem = "";
    [ObservableProperty] private int reasonIndex;
    [ObservableProperty] private int addresseeIndex;
    [ObservableProperty] private string draft = "";
    [ObservableProperty] private string message = "";
    [ObservableProperty] private string signals = "";
    [ObservableProperty] private DateTime? lastStep = DateTime.Today;
    [ObservableProperty] private string intervalMonths = "36";
    [ObservableProperty] private string payDay = "27";
    [ObservableProperty] private string stepPreview = "";
    [ObservableProperty] private string payPreview = "";
    [ObservableProperty] private string status = "";
    private DateOnly? stepDate;
    private DateOnly? paymentDate;
    private TaxCertificate? certificate;
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");
    [ObservableProperty] private IReadOnlyList<ToolboxArchive> archives = [];
    [ObservableProperty] private ToolboxArchive? selectedArchive;
    [ObservableProperty] private string certificateSummary = "";
    [ObservableProperty] private bool canCompareCertificate;
    [ObservableProperty] private int exampleMonthIndex = -1;
    [ObservableProperty] private string exampleSummary = "";
    [ObservableProperty] private bool isExampleDecember;

    public string[] ExampleMonths => new[] { new DateOnly(2026, 11, 1), new DateOnly(2026, 12, 1) }
        .Select(month => month.ToString("MMMM yyyy", presentation.SelectedLanguage.DateCulture)).ToArray();

    public void ShowExample()
    {
        OnPropertyChanged(nameof(ExampleMonths));
        ExampleMonthIndex = 1;
    }

    partial void OnExampleMonthIndexChanged(int value)
    {
        IsExampleDecember = value == 1;
        if (value is < 0 or > 1)
        {
            ExampleSummary = "";
            return;
        }

        // Synthetic pension from the 1.12 demonstration, with a thirteenth payment in December.
        const decimal novemberGross = 1650m;
        const decimal novemberDeductions = 282.75m;
        const decimal extraPayment = 1650m;
        var earnings = novemberGross + (IsExampleDecember ? extraPayment : 0m);
        var deductions = IsExampleDecember ? 542.15m : novemberDeductions;
        var rows = new List<string> { MoneyLine("DetailEarnings", earnings) };
        if (IsExampleDecember)
            rows.Add(MoneyLine("DetailThirteenth", extraPayment));
        rows.Add(MoneyLine("DetailDeductions", deductions));
        rows.Add(MoneyLine("NuviDeclaredNet", earnings - deductions));
        if (IsExampleDecember)
            rows.Add(MoneyLine("PreviousMonthDifference", earnings - deductions - (novemberGross - novemberDeductions)));
        ExampleSummary = string.Join('\n', rows);
    }

    private string MoneyLine(string key, decimal amount) =>
        $"{presentation.Translate(key)} · {amount.ToString("C", Italian)}";

    partial void OnSelectedArchiveChanged(ToolboxArchive? value)
    {
        if (certificate is not null)
            DisplayCertificate([]);
    }

    public IReadOnlyList<string> ClarificationReasons => Translate("ReasonMeaning", "ReasonChanged", "ReasonIncorrect", "ReasonMissing");
    public IReadOnlyList<string> Addressees => Translate("Employer", "Personnel", "Consultant");

    public void Clear()
    {
        certificate = null;
        CertificateSummary = "";
        CanCompareCertificate = false;
        SelectedArchive = null;
        Archives = [];
        Query = "";
        Answer = "";
        Message = "";
        PayslipItem = "";
        Status = "";
    }

    public void Refresh()
    {
        Glossary = LegacyTools.SearchGlossary(Query, presentation.SelectedLanguage);
        OnPropertyChanged(nameof(ClarificationReasons));
        OnPropertyChanged(nameof(Addressees));
    }

    partial void OnQueryChanged(string value)
    {
        Glossary = LegacyTools.SearchGlossary(value, presentation.SelectedLanguage);
        Answer = "";
    }

    partial void OnPayslipItemChanged(string value) => Draft = "";
    partial void OnReasonIndexChanged(int value) => Draft = "";
    partial void OnAddresseeIndexChanged(int value) => Draft = "";
    partial void OnMessageChanged(string value) => Signals = "";
    partial void OnLastStepChanged(DateTime? value) => InvalidateStep();
    partial void OnIntervalMonthsChanged(string value) => InvalidateStep();

    partial void OnPayDayChanged(string value)
    {
        paymentDate = null;
        PayPreview = "";
        SavePayReminderCommand.NotifyCanExecuteChanged();
    }

    partial void OnDraftChanged(string value)
    {
        CopyDraftCommand.NotifyCanExecuteChanged();
        ShareDraftCommand.NotifyCanExecuteChanged();
    }

    [RelayCommand]
    private void AskNuvi()
    {
        if (string.IsNullOrWhiteSpace(Query))
        {
            Answer = presentation.Translate("AskTermHelp");
            return;
        }

        var matches = LegacyTools.SearchGlossary(Query, presentation.SelectedLanguage).Take(3).ToArray();
        Answer = matches.Length > 0
            ? string.Join("\n\n", matches.Select(row => $"{row.Term} · {row.Explanation}"))
            : presentation.Translate("QuestionNotFound");
    }

    [RelayCommand]
    private void BuildDraft()
    {
        Status = "";
        if (string.IsNullOrWhiteSpace(PayslipItem) || PayslipItem.Length > 120 || ReasonIndex is < 0 or > 3 || AddresseeIndex is < 0 or > 2)
        {
            Status = presentation.Translate("PayslipItemHint");
            return;
        }

        Draft = LegacyTools.ComposeClarification(PayslipItem, (ClarificationReason)ReasonIndex, AddresseeIndex);
    }

    private bool HasDraft() => Draft.Length > 0;

    [RelayCommand(CanExecute = nameof(HasDraft))]
    private async Task CopyDraftAsync()
    {
        var error = await UserOperation.RunAsync(logger, "draft_copy", () => Clipboard.Default.SetTextAsync(Draft));
        Status = presentation.Translate(error is null ? "DraftCopied" : "GuideActionFailed");
    }

    [RelayCommand(CanExecute = nameof(HasDraft))]
    private async Task ShareDraftAsync()
    {
        var error = await UserOperation.RunAsync(logger, "draft_share",
            () => Share.Default.RequestAsync(new ShareTextRequest { Text = Draft, Title = presentation.Translate("ClarificationTool") }));
        Status = error is null ? "" : presentation.Translate("GuideActionFailed");
    }

    [RelayCommand]
    private void CheckMessage()
    {
        if (string.IsNullOrWhiteSpace(Message))
        {
            Signals = presentation.Translate("PasteMessage");
            return;
        }

        var found = LegacyTools.MessageSignals(Message);
        Signals = found.Count > 0
            ? string.Join("\n", found.Select(key => "• " + presentation.Translate(key)))
            : presentation.Translate("ShieldNoSignals");
    }

    [RelayCommand]
    private void PreviewStep()
    {
        Status = "";
        stepDate = LastStep is { } date && int.TryParse(IntervalMonths, out var months)
            ? LegacyTools.NextSeniorityMonth(DateOnly.FromDateTime(date), months, DateOnly.FromDateTime(DateTime.Today))
            : null;
        StepPreview = stepDate is { } next ? next.ToString("MMMM yyyy", presentation.SelectedLanguage.DateCulture)
            : presentation.Translate("StepInputError");
        SaveStepReminderCommand.NotifyCanExecuteChanged();
    }

    [RelayCommand]
    private void PreviewPay()
    {
        Status = "";
        paymentDate = int.TryParse(PayDay, out var day) ? LegacyTools.NextPayDate(day, DateOnly.FromDateTime(DateTime.Today)) : null;
        PayPreview = paymentDate is { } next ? next.ToString("D", presentation.SelectedLanguage.DateCulture)
            : presentation.Translate("PayInputError");
        SavePayReminderCommand.NotifyCanExecuteChanged();
    }

    private bool HasStepDate() => stepDate.HasValue;
    private bool HasPayDate() => paymentDate.HasValue;

    [RelayCommand(CanExecute = nameof(HasStepDate))]
    private Task SaveStepReminderAsync() => SaveReminderAsync(stepDate, seniority: true);

    [RelayCommand(CanExecute = nameof(HasPayDate))]
    private Task SavePayReminderAsync() => SaveReminderAsync(paymentDate, seniority: false);

    private async Task SaveReminderAsync(DateOnly? date, bool seniority)
    {
        if (date is not { } valid)
            return;

        var bytes = System.Text.Encoding.UTF8.GetBytes(LegacyTools.ExportReminder(valid, seniority, DateTimeOffset.UtcNow));
        var error = await UserOperation.RunAsync(logger, "reminder_export", async () =>
        {
            var saved = await export.SaveAsync(seniority ? "scatto-cedolino.ics" : "stipendio-cedolino.ics", "text/calendar", bytes);
            Status = presentation.Translate(saved ? "ReminderSaved" : "ExportCancelled");
        });
        if (error is not null)
            Status = presentation.Translate("GuideActionFailed");
    }

    [RelayCommand]
    private Task FindArchivesAsync() => ExecuteAsync("tools_archives", async () =>
    {
        if (!await ConfirmUnlockAsync())
            return;

        var found = await store.ListAsync(CancellationToken.None);
        Archives = found.Select((archive, index) => new ToolboxArchive(archive.Id,
            $"{presentation.Translate("ProtectedArchive")} {index + 1} · {archive.Documents} {presentation.Translate("Documents")}"))
            .ToArray();
        SelectedArchive = Archives.FirstOrDefault();
        if (SelectedArchive is null)
            Status = presentation.Translate("ChooseArchive");
    });

    [RelayCommand]
    private Task ReadCertificateAsync() => ExecuteAsync("certificate_read", async () =>
    {
        var selected = await FilePicker.Default.PickAsync(new PickOptions
        {
            PickerTitle = presentation.Translate("CertificationTool"),
            FileTypes = FilePickerFileType.Pdf
        });
        if (selected is null)
            return;

        certificate = null;
        CertificateSummary = "";
        CanCompareCertificate = false;
        await using var stream = await selected.OpenReadAsync();
        certificate = await certificateReader.ReadCertificateAsync(stream, CancellationToken.None);
        if (!certificate.HasAmounts)
        {
            certificate = null;
            Status = presentation.Translate("CertificateUnreadable");
            return;
        }
        CanCompareCertificate = certificate.IncomeYear.HasValue;
        DisplayCertificate([]);
    });

    [RelayCommand]
    private Task CompareCertificateAsync() => ExecuteAsync("certificate_compare", async () =>
    {
        if (certificate?.IncomeYear is null)
            return;
        if (SelectedArchive is not { } archive)
        {
            Status = presentation.Translate("ChooseArchive");
            return;
        }
        if (!await ConfirmUnlockAsync() || SelectedArchive != archive)
            return;

        var contents = await contentsReader.ReadAsync(archive.Id);
        if (SelectedArchive == archive)
            DisplayCertificate(contents.Documents);
    });

    [RelayCommand]
    private Task ExportArchiveAsync() => ExecuteAsync("full_csv_export", async () =>
    {
        if (SelectedArchive is not { } archive)
        {
            Status = presentation.Translate("ChooseArchive");
            return;
        }
        if (!await ConfirmUnlockAsync() || SelectedArchive != archive)
            return;

        var contents = await contentsReader.ReadAsync(archive.Id);
        if (SelectedArchive != archive)
            return;
        var csv = ArchiveSpreadsheet.Export(contents.Documents);
        var saved = await export.SaveAsync("cedolino-chiaro-archivio.csv", "text/csv", System.Text.Encoding.UTF8.GetBytes("\uFEFF" + csv));
        Status = presentation.Translate(saved ? "CsvSaved" : "ExportCancelled");
    });

    private void DisplayCertificate(IEnumerable<ArchivedPayroll> documents)
    {
        if (certificate is not { } result)
            return;

        var year = result.IncomeYear?.ToString(Italian) ?? presentation.Translate("PeriodUnavailable");
        var lines = TaxCertificateComparison.Compare(result, documents).Select(row =>
        {
            var label = presentation.Translate(row.LabelKey);
            var reported = row.ArchiveAmount?.ToString("C", Italian) ?? presentation.Translate("NuviUnavailable");
            var difference = row.ArchiveAmount is { } amount
                ? $" · Δ {(row.CertificateAmount - amount).ToString("C", Italian)}" : "";
            return $"{label} · CU {row.CertificateAmount.ToString("C", Italian)}\n" +
                $"{presentation.Translate("ProtectedArchive")}: {reported}{difference}";
        });
        CertificateSummary = year + "\n\n" + string.Join("\n\n", lines);
    }

    private async Task<bool> ConfirmUnlockAsync()
    {
        if (await device.ConfirmAsync())
            return true;
        Status = presentation.Translate("UnlockCancelled");
        return false;
    }

    private async Task ExecuteAsync(string operation, Func<Task> action)
    {
        Status = "";
        if (await UserOperation.RunAsync(logger, operation, action) is not null)
            Status = presentation.Translate("GuideActionFailed");
    }

    public async Task OpenOfficialSourceAsync(string source)
    {
        var result = source switch
        {
            "inps" => "https://www.inps.it/",
            "tax" => "https://infoprecompilata.agenziaentrate.gov.it/portale/",
            "cu" => "https://infoprecompilata.agenziaentrate.gov.it/portale/semplificata-mod-cu",
            "shield" => "https://www.inps.it/it/it/inps-comunica/dossier/vademecum-antitruffe/truffe-tramite-sms-lo-smishing.html",
            _ => throw new ArgumentOutOfRangeException(nameof(source))
        };
        var error = await UserOperation.RunAsync(logger, "official_source",
            () => Browser.Default.OpenAsync(new Uri(result), BrowserLaunchMode.External));
        Status = error is null ? "" : presentation.Translate("GuideActionFailed");
    }

    private string[] Translate(params string[] keys) => keys.Select(presentation.Translate).ToArray();

    private void InvalidateStep()
    {
        stepDate = null;
        StepPreview = "";
        SaveStepReminderCommand.NotifyCanExecuteChanged();
    }
}
