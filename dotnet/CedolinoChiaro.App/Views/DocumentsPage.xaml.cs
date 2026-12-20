using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class DocumentsPage : ContentPage
{
    private readonly DocumentsViewModel model;

    public DocumentsPage(DocumentsViewModel model)
    {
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

        var resources = Microsoft.Maui.Controls.Application.Current!.Resources;
        foreach (var button in new[] { ImportTab, ArchiveTab, DiaryTab, ReportTab })
            button.Style = (Style)resources[button == tab ? "SelectedSection" : "ToolRow"];
    }
}
