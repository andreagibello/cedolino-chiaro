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

    private void SelectSection(View panel, Button tab)
    {
        ImportPanel.IsVisible = panel == ImportPanel;
        ArchivePanel.IsVisible = panel == ArchivePanel;
        DiaryPanel.IsVisible = panel == DiaryPanel;
        ReportPanel.IsVisible = panel == ReportPanel;
        ArchiveAccess.IsVisible = panel != ImportPanel;
        ReadArchive.IsVisible = panel != ReportPanel;

        foreach (var button in new[] { ImportTab, ArchiveTab, DiaryTab, ReportTab })
        {
            button.FontAttributes = button == tab ? FontAttributes.Bold : FontAttributes.None;
            button.BorderWidth = button == tab ? 2 : 0;
            button.SetAppThemeColor(Button.BorderColorProperty, Color.FromArgb("#105F54"), Color.FromArgb("#92E4D0"));
        }
    }
}
