using CedolinoChiaro.App.ViewModels;

namespace CedolinoChiaro.App.Views;

public partial class DocumentsPage : ContentPage
{
    private readonly DocumentsViewModel model;

    public DocumentsPage(DocumentsViewModel model)
    {
        InitializeComponent();
        BindingContext = this.model = model;
    }

    protected override void OnAppearing()
    {
        base.OnAppearing();
        model.RefreshLanguage();
    }

    protected override void OnDisappearing()
    {
        model.Clear();
        base.OnDisappearing();
    }
}
