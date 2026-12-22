using CedolinoChiaro.App.Services;
using CedolinoChiaro.App.ViewModels;
using CedolinoChiaro.App.Views;
using CedolinoChiaro.Application;
using CedolinoChiaro.Infrastructure;

namespace CedolinoChiaro.App;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        var builder = MauiApp.CreateBuilder().UseMauiApp<App>();
        var archivePath = Path.Combine(FileSystem.AppDataDirectory, "archives.sqlite3");
        builder.Services.AddSingleton<IArchiveKeyProvider>(_ => new DeviceArchiveKey(archivePath));
        builder.Services.AddSingleton(services =>
            new EncryptedArchiveStore(archivePath, services.GetRequiredService<IArchiveKeyProvider>()));
        builder.Services.AddSingleton<IArchiveStore>(services => services.GetRequiredService<EncryptedArchiveStore>());
        builder.Services.AddSingleton<IArchiveDiary>(services => services.GetRequiredService<EncryptedArchiveStore>());
        builder.Services.AddSingleton<LegacyBackupReader>();
        builder.Services.AddSingleton<ILegacyBackupReader>(services => services.GetRequiredService<LegacyBackupReader>());
        builder.Services.AddSingleton<ILegacyBackupWriter>(services => services.GetRequiredService<LegacyBackupReader>());
        builder.Services.AddSingleton<PdfPayrollReader>();
        builder.Services.AddSingleton<IPdfPayrollReader>(services => services.GetRequiredService<PdfPayrollReader>());
        builder.Services.AddSingleton<ITaxCertificateReader>(services => services.GetRequiredService<PdfPayrollReader>());
#if ANDROID
        builder.Services.AddSingleton<IPayrollImageReader, AndroidPayrollOcr>();
#elif IOS
        builder.Services.AddSingleton<IPayrollImageReader, ApplePayrollOcr>();
#endif
        builder.Services.AddSingleton<IDeviceUnlock, PlatformDeviceUnlock>();
        builder.Services.AddSingleton<IDocumentExport, PlatformDocumentExport>();
        builder.Services.AddSingleton(Preferences.Default);
        builder.Services.AddSingleton<PresentationPreferences>();
        builder.Services.AddSingleton<NuviGuidance>();
        builder.Services.AddSingleton<ArchiveImport>();
        builder.Services.AddSingleton<ArchiveExport>();
        builder.Services.AddSingleton<ArchiveReports>();
        builder.Services.AddSingleton<ArchiveContentsReader>();
        builder.Services.AddTransient<DocumentsViewModel>();
        builder.Services.AddTransient<SimulatorViewModel>();
        builder.Services.AddTransient<HomePage>();
        builder.Services.AddTransient<DocumentsPage>();
        builder.Services.AddTransient<MorePage>();
        builder.Services.AddTransient<SimulatorPage>();
        builder.Services.AddTransient<GuidePage>();
        builder.Services.AddTransient<ToolboxViewModel>();
        builder.Services.AddTransient<ToolboxPage>();
        return builder.Build();
    }
}
