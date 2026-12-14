using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.Views;

namespace CedolinoChiaro.App;

public partial class App : Microsoft.Maui.Controls.Application
{
    private readonly IServiceProvider services;

    public App(IServiceProvider services, PresentationPreferences presentation)
    {
        InitializeComponent();
        this.services = services;
        ApplyTypeScale();
        presentation.PropertyChanged += (_, change) =>
        {
            if (change.PropertyName == nameof(PresentationPreferences.EasyMode))
                ApplyTypeScale();
        };

        void ApplyTypeScale()
        {
            Resources["BodyFontSize"] = presentation.BodyFontSize;
            Resources["SectionFontSize"] = presentation.SectionFontSize;
        }
    }

    protected override Window CreateWindow(IActivationState? activationState)
    {
        var tabs = new TabBar();
        AddTab<HomePage>(tabs, "Oggi", "oggi");
        AddTab<DocumentsPage>(tabs, "Documenti", "documenti");
        AddTab<SimulatorPage>(tabs, "Simula", "simula");
        AddTab<GuidePage>(tabs, "Nuvi", "nuvi");
        var shell = new Shell { FlyoutBehavior = FlyoutBehavior.Disabled };
        shell.SetAppThemeColor(Shell.TabBarBackgroundColorProperty, Color.FromArgb("#FFFFFF"), Color.FromArgb("#1C2A2A"));
        shell.SetAppThemeColor(Shell.TabBarTitleColorProperty, Color.FromArgb("#105F54"), Color.FromArgb("#92E4D0"));
        shell.SetAppThemeColor(Shell.TabBarUnselectedColorProperty, Color.FromArgb("#43605E"), Color.FromArgb("#B3C9C6"));
        shell.Items.Add(tabs);
        return new Window(shell);
    }

    internal static void ShowTab(string route)
    {
        if (Shell.Current?.CurrentItem is { } tabBar &&
            tabBar.Items.FirstOrDefault(tab => tab.Items.Any(page => page.Route == route)) is { } target)
            tabBar.CurrentItem = target;
    }

    private void AddTab<TPage>(TabBar tabs, string title, string route) where TPage : ContentPage
    {
        tabs.Items.Add(new ShellContent
        {
            Title = title,
            Route = route,
            ContentTemplate = new DataTemplate(() => services.GetRequiredService<TPage>())
        });
    }
}
