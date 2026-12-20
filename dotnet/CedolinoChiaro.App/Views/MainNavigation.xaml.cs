namespace CedolinoChiaro.App.Views;

public partial class MainNavigation : ContentView
{
    public static readonly BindableProperty ActiveRouteProperty =
        BindableProperty.Create(nameof(ActiveRoute), typeof(string), typeof(MainNavigation), string.Empty);

    public MainNavigation()
    {
        InitializeComponent();
        BindingContext = this;
    }

    public string ActiveRoute
    {
        get => (string)GetValue(ActiveRouteProperty);
        set => SetValue(ActiveRouteProperty, value);
    }

    private void OnTab(object? sender, EventArgs args)
    {
        if (sender is Button { CommandParameter: string route } && route != ActiveRoute)
            App.ShowTab(route);
    }
}
