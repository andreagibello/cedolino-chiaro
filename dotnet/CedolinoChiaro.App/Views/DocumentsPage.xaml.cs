using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class DocumentsPage : ContentPage
{
    private readonly NuviGuidance guidance;
    private readonly DocumentsViewModel model;

    public DocumentsPage(DocumentsViewModel model, NuviGuidance guidance)
    {
        this.guidance = guidance;
        InitializeComponent();
        BindingContext = this.model = model;
        SelectSection(ImportPanel, ImportTab);
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        model.RefreshLanguage();
    }

    protected override void OnDisappearing()
    {
        model.Clear();
        SelectSection(ImportPanel, ImportTab);
        base.OnDisappearing();
    }

    private void ShowImport(object? sender, EventArgs args) => SelectSection(ImportPanel, ImportTab);
    private void ShowArchive(object? sender, EventArgs args) => SelectSection(ArchivePanel, ArchiveTab);
    private void ShowDiary(object? sender, EventArgs args) => SelectSection(DiaryPanel, DiaryTab);
    private void ShowReport(object? sender, EventArgs args) => SelectSection(ReportPanel, ReportTab);

    private async void ReadPdf(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "ChoosePdf", "NuviImportHelp", model.ReadPdfCommand);

    private async void CapturePhoto(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "TakePhoto", "NuviPhotoHelp", model.CapturePhotoCommand);

    private async void PickPhoto(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "ChoosePhoto", "NuviPhotoHelp", model.PickPhotoCommand);

    private async void OpenArchive(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "OpenArchive", "NuviArchiveHelp", model.OpenArchiveCommand);

    private async void ImportBackup(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "SelectBackup", "GuideRestoreHelp", model.ImportBackupCommand);

    private async void ExportBackup(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "ExportBackup", "NuviBackupHelp", model.ExportBackupCommand);

    private async void ExportDiaryCalendar(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "ExportDiaryCalendar", "NuviCalendarHelp", model.ExportDiaryCalendarCommand);

    private async void ExportReport(object? sender, EventArgs args) =>
        await guidance.RunActionAsync(this, "ExportCsv", "NuviSummaryHelp", model.ExportReportCommand);

    private void ToggleSearch(object? sender, EventArgs args)
    {
        ArchiveSearchPanel.IsVisible = !ArchiveSearchPanel.IsVisible;
        if (ArchiveSearchPanel.IsVisible)
            ArchiveSearch.Focus();
        else
            CloseSearch();
    }

    private void CloseSearch()
    {
        ArchiveSearch.Unfocus();
        ArchiveSearchPanel.IsVisible = false;
        model.PayrollQuery = string.Empty;
    }

    private void SelectSection(View panel, Button tab)
    {
        ImportPanel.IsVisible = panel == ImportPanel;
        ArchivePanel.IsVisible = panel == ArchivePanel;
        ArchiveSearchSlot.IsVisible = ArchivePanel.IsVisible;
        if (!ArchivePanel.IsVisible && ArchiveSearchPanel.IsVisible)
            CloseSearch();
        DiaryPanel.IsVisible = panel == DiaryPanel;
        ReportPanel.IsVisible = panel == ReportPanel;
        ArchiveAccess.IsVisible = panel != ImportPanel;
        ReadArchive.IsVisible = panel != ReportPanel;

        var hint = panel == ImportPanel ? ("import", "ImportSection", "NuviImportHelp")
            : panel == ArchivePanel ? ("archive", "ArchiveSection", "NuviArchiveHelp")
            : panel == DiaryPanel ? ("diary", "DiarySection", "NuviDiaryHelp")
            : ("summary", "SummarySection", "NuviSummaryHelp");
        ContextHelp.Show(guidance, hint.Item1, hint.Item2, hint.Item3);

        var resources = Microsoft.Maui.Controls.Application.Current!.Resources;
        foreach (var button in new[] { ImportTab, ArchiveTab, DiaryTab, ReportTab })
            button.Style = (Style)resources[button == tab ? "SelectedSection" : "ToolRow"];
    }
}
