package it.cedolino.spiegato;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import android.view.Window;
import android.Manifest;
import android.content.pm.PackageManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.widget.FrameLayout;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import android.app.KeyguardManager;
import android.content.SharedPreferences;
import android.hardware.fingerprint.FingerprintManager;
import android.os.CancellationSignal;
import android.provider.CalendarContract;
import android.speech.RecognizerIntent;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import org.json.JSONArray;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Guscio Android dell'app: mostra l'interfaccia web in assets/ e le offre
 * la scelta dei file, l'apertura dei PDF da altre app e la sintesi vocale.
 * L'archivio dei cedolini è cifrato due volte: con il PIN (Cassaforte) e con una
 * chiave custodita dal telefono (Android Keystore), che non può essere copiata.
 * L'unico accesso a internet è lo scaricamento delle spiegazioni aggiornate:
 * nessun dato del cedolino viene mai inviato.
 */
public class MainActivity extends Activity {

    private static final int RICHIESTA_FILE = 1;
    private static final int RICHIESTA_CAMERA = 2;
    private static final int RICHIESTA_CONDIVIDI = 3;
    private static final int RICHIESTA_VOCE = 4;
    private String testoInAttesa;
    private PermissionRequest richiestaCameraInAttesa;

    /**
     * L'interfaccia è servita dagli asset dell'app tramite questo indirizzo interno
     * (lo stesso usato da WebViewAssetLoader di Google): nessun accesso ai file locali,
     * e la pagina non può caricare nient'altro.
     */
    private static final String ORIGINE = "https://appassets.androidplatform.net/";
    private static final int MAX_BYTE = 20 * 1024 * 1024;   // per file (foto grandi comprese)
    private static final int MAX_FILE = 30;                 // file condivisi insieme

    private WebView web;
    private ValueCallback<Uri[]> callbackFile;
    private TextToSpeech voce;
    private volatile String linguaVoce = "it-IT", promptVoce = "Chiedimi qualcosa sul tuo cedolino", testoSi = "Sì", testoNo = "No";
    private boolean vocePronTa;
    private boolean paginaPronta;
    private final ArrayList<Uri> fileInAttesa = new ArrayList<Uri>();
    /** Documenti ricevuti, in memoria finché la pagina non li legge (una volta sola). */
    private final Map<String, byte[]> ricevuti = java.util.Collections.synchronizedMap(new HashMap<String, byte[]>());
    private final java.security.SecureRandom caso = new java.security.SecureRandom();

    // --- Archivio cifrato ---
    private static final String ALIAS_CHIAVE = "cedolino_archivio";
    private static final int TENTATIVI_LIBERI = 5;
    private Cassaforte.Sessione sessione;   // presente solo quando un archivio è aperto
    private String profiloAperto;           // di chi è l'archivio aperto
    private CancellationSignal annullaImpronta;
    private boolean sceltaFileInCorso;      // il selettore file non deve bloccare l'archivio
    private FrameLayout radice;
    private int coloreBarre = Color.rgb(0xf6, 0xf3, 0xee);

    private boolean notteDiSistema() {
        return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    }

    /** Colore delle barre di sistema uguale allo sfondo dell'app; icone scure se lo sfondo è chiaro. */
    @SuppressWarnings("deprecation")
    private void applicaBarre(int colore, boolean chiaro) {
        coloreBarre = colore;
        if (radice != null) radice.setBackgroundColor(colore);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(colore);
            getWindow().setNavigationBarColor(colore);
        }
        View d = getWindow().getDecorView();
        int f = d.getSystemUiVisibility();
        if (Build.VERSION.SDK_INT >= 23) f = chiaro ? (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        // 0x10 = SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR (API 26): si compila con le librerie di Android 6
        if (Build.VERSION.SDK_INT >= 26) f = chiaro ? (f | 0x10) : (f & ~0x10);
        d.setSystemUiVisibility(f);
        if (Build.VERSION.SDK_INT >= 30) {
            try {   // WindowInsetsController (API 30), via riflessione per lo stesso motivo
                Object ctl = getWindow().getClass().getMethod("getInsetsController").invoke(getWindow());
                if (ctl != null) {
                    int m = 8 | 16;   // APPEARANCE_LIGHT_STATUS_BARS | APPEARANCE_LIGHT_NAVIGATION_BARS
                    ctl.getClass().getMethod("setSystemBarsAppearance", int.class, int.class).invoke(ctl, chiaro ? m : 0, m);
                }
            } catch (Exception e) { /* non indispensabile */ }
        }
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        js("window.temaSistema && temaSistema(" + notteDiSistema() + ")");
    }

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        applicaBarre(notteDiSistema() ? Color.rgb(0x12, 0x14, 0x17) : Color.rgb(0xf6, 0xf3, 0xee), !notteDiSistema());

        web = new WebView(this);
        // Contenitore blu: con Android 15+ l'app va "da bordo a bordo", quindi lasciamo
        // spazio a barra di stato e barra di navigazione con dei margini.
        radice = new FrameLayout(this);
        radice.setBackgroundColor(coloreBarre);
        radice.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        radice.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            @SuppressWarnings("deprecation")
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(),
                        in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            }
        });
        setContentView(radice);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // solo preferenze e spiegazioni scaricate
        s.setAllowFileAccess(false);            // nessun accesso ai file del telefono
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        s.setTextZoom(100);
        s.setBuiltInZoomControls(false);

        web.addJavascriptInterface(new Ponte(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                // La pagina non può navigare altrove: resta sempre l'app.
                return !url.startsWith(ORIGINE);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return servi(req.getUrl().toString());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                paginaPronta = true;
                js("window.temaSistema && temaSistema(" + notteDiSistema() + ")");
                if (testoInAttesa != null) {
                    js("window.riceviTesto && riceviTesto(" + JSONObject.quote(testoInAttesa) + ")");
                    testoInAttesa = null;
                }
                if (!fileInAttesa.isEmpty()) {
                    ArrayList<Uri> l = new ArrayList<Uri>(fileInAttesa);
                    fileInAttesa.clear();
                    inviaFile(l);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Finestre di avviso con il nome dell'app come titolo (non l'indirizzo interno della pagina)
            @Override
            public boolean onJsAlert(WebView view, String url, String messaggio, final android.webkit.JsResult esito) {
                new android.app.AlertDialog.Builder(MainActivity.this)
                        .setTitle("Cedolino Chiaro").setMessage(messaggio).setCancelable(false)
                        .setPositiveButton("OK", new android.content.DialogInterface.OnClickListener() {
                            @Override public void onClick(android.content.DialogInterface d, int w) { esito.confirm(); }
                        }).show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String messaggio, final android.webkit.JsResult esito) {
                new android.app.AlertDialog.Builder(MainActivity.this)
                        .setTitle("Cedolino Chiaro").setMessage(messaggio).setCancelable(false)
                        .setPositiveButton(testoSi, new android.content.DialogInterface.OnClickListener() {
                            @Override public void onClick(android.content.DialogInterface d, int w) { esito.confirm(); }
                        })
                        .setNegativeButton(testoNo, new android.content.DialogInterface.OnClickListener() {
                            @Override public void onClick(android.content.DialogInterface d, int w) { esito.cancel(); }
                        }).show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (callbackFile != null) callbackFile.onReceiveValue(null);
                callbackFile = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                // Il pulsante "foto" chiede immagini, quello "PDF" chiede documenti.
                boolean immagini = false;
                for (String t : params.getAcceptTypes()) if (t != null && t.startsWith("image")) immagini = true;
                if (immagini) {
                    i.setType("image/*");
                } else {
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "text/plain"});
                }
                try {
                    sceltaFileInCorso = true;
                    startActivityForResult(Intent.createChooser(i, "Scegli il cedolino"), RICHIESTA_FILE);
                } catch (ActivityNotFoundException e) {
                    callbackFile = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest richiesta) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() { gestisciRichiestaCamera(richiesta); }
                });
            }
        });

        voce = new TextToSpeech(this, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int esito) {
                if (esito == TextToSpeech.SUCCESS) {
                    impostaLinguaVoce();
                    voce.setSpeechRate(0.9f);
                    voce.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override public void onStart(String id) { }
                        @Override public void onDone(String id) { js("window.letturaFinita && letturaFinita()"); }
                        @Override public void onError(String id) { js("window.letturaFinita && letturaFinita()"); }
                    });
                    vocePronTa = true;
                }
            }
        });

        pulisciCondivisi();
        web.loadUrl(ORIGINE + "index.html");
        gestisciIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        gestisciIntent(intent);
    }

    /**
     * Documenti arrivati da un'altra app: "Apri con" (VIEW), "Condividi" di un file (SEND)
     * o di più file insieme (SEND_MULTIPLE). PDF e foto.
     */
    private void gestisciIntent(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        ArrayList<Uri> uris = new ArrayList<Uri>();
        String azione = intent.getAction();
        if (Intent.ACTION_VIEW.equals(azione)) {
            if (intent.getData() != null) uris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(azione)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
            // Un testo condiviso (SMS o email sospetta) va allo scudo anti-truffa
            CharSequence testo = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (u == null && testo != null && testo.length() > 0) {
                String t = testo.toString();
                if (t.length() > 5000) t = t.substring(0, 5000);
                setIntent(new Intent(Intent.ACTION_MAIN));
                if (paginaPronta) js("window.riceviTesto && riceviTesto(" + JSONObject.quote(t) + ")");
                else testoInAttesa = t;
                return;
            }
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(azione)) {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) for (Uri u : l) if (u != null) uris.add(u);
        } else {
            return;
        }
        // alcune app mettono i file solo nella ClipData
        if (uris.isEmpty() && intent.getClipData() != null)
            for (int i = 0; i < intent.getClipData().getItemCount(); i++) {
                Uri u = intent.getClipData().getItemAt(i).getUri();
                if (u != null) uris.add(u);
            }
        if (uris.isEmpty()) return;
        while (uris.size() > MAX_FILE) uris.remove(uris.size() - 1);
        setIntent(new Intent(Intent.ACTION_MAIN)); // non rielaborare gli stessi file a una rotazione
        if (paginaPronta) inviaFile(uris);
        else { fileInAttesa.clear(); fileInAttesa.addAll(uris); }
    }

    /** Legge i file in sottofondo e li passa alla pagina uno alla volta. */
    private void inviaFile(final List<Uri> uris) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                final int n = uris.size();
                js("window.riceviInizio && riceviInizio(" + n + ")");
                // (ogni errore sotto è gestito file per file)
                for (int k = 0; k < n; k++) {
                    Uri uri = uris.get(k);
                    String nome = nomeFile(uri);
                    try {
                        String tipo = getContentResolver().getType(uri);
                        InputStream in = getContentResolver().openInputStream(uri);
                        if (in == null) throw new Exception("non leggibile");
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[65536];
                        int letti, totale = 0;
                        try {
                            while ((letti = in.read(buf)) > 0) {
                                totale += letti;
                                if (totale > MAX_BYTE) throw new Exception("file troppo grande");
                                out.write(buf, 0, letti);
                            }
                        } finally { in.close(); }
                        byte[] b = new byte[16];
                        caso.nextBytes(b);
                        StringBuilder token = new StringBuilder();
                        for (byte x : b) token.append(String.format("%02x", x));
                        ricevuti.put(token.toString(), out.toByteArray());
                        js("window.riceviFileAndroid && riceviFileAndroid(" + JSONObject.quote(nome) + ","
                                + JSONObject.quote(tipo == null ? "" : tipo) + ",'ricevuti/" + token + "'," + k + "," + n + ")");
                    } catch (Throwable e) {
                        js("window.riceviFileAndroid && riceviFileAndroid(" + JSONObject.quote(nome) + ",null,null," + k + "," + n + ")");
                    }
                }
            }
        }).start();
    }

    private String nomeFile(Uri uri) {
        String nome = "documento";
        Cursor c = null;
        try {
            c = getContentResolver().query(uri, null, null, null, null);
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (i >= 0 && c.getString(i) != null) nome = c.getString(i);
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.close();
        }
        return nome;
    }

    @Override
    protected void onActivityResult(int richiesta, int esito, Intent dati) {
        if (richiesta == RICHIESTA_FILE || richiesta == RICHIESTA_CONDIVIDI || richiesta == RICHIESTA_VOCE) sceltaFileInCorso = false;
        if (richiesta == RICHIESTA_VOCE) {
            String detto = null;
            if (esito == RESULT_OK && dati != null) {
                ArrayList<String> r = dati.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) detto = r.get(0);
            }
            js("window.risultatoVoce && risultatoVoce(" + (detto == null ? "null" : JSONObject.quote(detto)) + ")");
            return;
        }
        if (richiesta == RICHIESTA_FILE && callbackFile != null) {
            Uri[] scelti = null;
            if (esito == RESULT_OK && dati != null && dati.getData() != null) scelti = new Uri[]{dati.getData()};
            callbackFile.onReceiveValue(scelti);
            callbackFile = null;
            return;
        }
        super.onActivityResult(richiesta, esito, dati);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.indietro ? indietro() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String gestito) {
                if (!"true".equals(gestito)) finish();
            }
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (voce != null) voce.stop();
        js("window.letturaFinita && letturaFinita()");
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!sceltaFileInCorso) js("window.appInPausa && appInPausa()"); // spegne la fotocamera
        if (annullaImpronta != null) { annullaImpronta.cancel(); annullaImpronta = null; }
        // Uscendo dall'app (tasto Home, schermo spento) l'archivio si richiude.
        if (!sceltaFileInCorso && sessione != null) {
            chiudiSessione();
            js("window.archivioBloccato && archivioBloccato()");
        }
    }

    @Override
    protected void onDestroy() {
        chiudiSessione();
        ricevuti.clear();
        if (voce != null) voce.shutdown();
        web.destroy();
        super.onDestroy();
    }



    private static final Map<String, String> TIPI = new HashMap<String, String>();
    static {
        TIPI.put("html", "text/html");
        TIPI.put("js", "application/javascript");
        TIPI.put("css", "text/css");
        TIPI.put("json", "application/json");
        TIPI.put("png", "image/png");
        TIPI.put("wasm", "application/wasm");
        TIPI.put("traineddata", "application/octet-stream");
    }

    /** Serve i file dagli asset; qualunque altra richiesta della pagina viene bloccata. */
    private WebResourceResponse servi(String url) {
        if (url.startsWith(ORIGINE)) {
            String percorso = url.substring(ORIGINE.length());
            int q = percorso.indexOf('?');
            if (q >= 0) percorso = percorso.substring(0, q);
            int h = percorso.indexOf('#');
            if (h >= 0) percorso = percorso.substring(0, h);
            if (percorso.isEmpty()) percorso = "index.html";
            if (percorso.startsWith("ricevuti/")) {
                byte[] dati = ricevuti.remove(percorso.substring(9));
                if (dati != null) {
                    Map<String, String> h2 = new HashMap<String, String>();
                    h2.put("Cache-Control", "no-store");
                    return new WebResourceResponse("application/octet-stream", null, 200, "OK", h2, new ByteArrayInputStream(dati));
                }
            }
            int punto = percorso.lastIndexOf('.');
            String tipo = punto >= 0 ? TIPI.get(percorso.substring(punto + 1)) : null;
            if (tipo != null && !percorso.contains("..")) {
                try {
                    Map<String, String> intestazioni = new HashMap<String, String>();
                    intestazioni.put("Content-Security-Policy",
                            "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
                            + "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; "
                            + "media-src 'self' blob: mediastream:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'");
                    intestazioni.put("X-Content-Type-Options", "nosniff");
                    return new WebResourceResponse(tipo, "UTF-8", 200, "OK", intestazioni,
                            getAssets().open(percorso));
                } catch (Exception ignored) { /* non trovato: sotto */ }
            }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }



    // ===================== Condivisione =====================

    private void pulisciCondivisi() {
        File[] vecchi = FileCondivisi.cartella(this).listFiles();
        if (vecchi != null) for (File f : vecchi) //noinspection ResultOfMethodCallIgnored
            f.delete();
    }

    private void apriCondivisione(final Intent invio, final String titolo) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    // l'archivio non si richiude mentre si sceglie a chi mandare il documento
                    sceltaFileInCorso = true;
                    startActivityForResult(Intent.createChooser(invio, titolo), RICHIESTA_CONDIVIDI);
                } catch (Exception e) {
                    sceltaFileInCorso = false;
                    js("alert('Non trovo app con cui condividere.')");
                }
            }
        });
    }

    // ===================== Fotocamera =====================

    /** La pagina chiede la fotocamera: solo la nostra origine e solo il video, mai il microfono. */
    private void gestisciRichiestaCamera(PermissionRequest richiesta) {
        boolean soloVideo = true;
        for (String r : richiesta.getResources())
            if (!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) soloVideo = false;
        if (!soloVideo || !richiesta.getOrigin().toString().startsWith(ORIGINE.substring(0, ORIGINE.length() - 1))) {
            richiesta.deny();
            return;
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            richiesta.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            richiestaCameraInAttesa = richiesta;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, RICHIESTA_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int codice, String[] permessi, int[] esiti) {
        if (codice == RICHIESTA_CAMERA && richiestaCameraInAttesa != null) {
            if (esiti.length > 0 && esiti[0] == PackageManager.PERMISSION_GRANTED)
                richiestaCameraInAttesa.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else
                richiestaCameraInAttesa.deny();
            richiestaCameraInAttesa = null;
        }
    }

    // ===================== Archivio cifrato =====================

    /** Ogni profilo (es. "io", "mamma") ha il suo archivio cifrato e il suo PIN. */
    private static boolean idValido(String id) { return id != null && id.matches("[a-z0-9]{1,16}"); }

    private File fileArchivio(String id) {
        return new File(getFilesDir(), "io".equals(id) ? "archivio.bin" : "archivio-" + id + ".bin");
    }

    private SharedPreferences prefs() { return getSharedPreferences("sicurezza", MODE_PRIVATE); }

    private synchronized void chiudiSessione() {
        if (sessione != null) sessione.cancella();
        sessione = null;
        profiloAperto = null;
    }

    /** Chiave AES generata e custodita dal telefono: non esce mai dal Keystore. */
    private SecretKey chiaveTelefono() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS_CHIAVE)) {
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(ALIAS_CHIAVE,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            return kg.generateKey();
        }
        return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS_CHIAVE, null)).getSecretKey();
    }

    private byte[] avvolgi(byte[] dati) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, chiaveTelefono());
        byte[] iv = c.getIV(), cifrato = c.doFinal(dati);
        byte[] out = new byte[1 + iv.length + cifrato.length];
        out[0] = (byte) iv.length;
        System.arraycopy(iv, 0, out, 1, iv.length);
        System.arraycopy(cifrato, 0, out, 1 + iv.length, cifrato.length);
        return out;
    }

    private byte[] svolgi(byte[] dati) throws Exception {
        int n = dati[0] & 0xff;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, chiaveTelefono(), new GCMParameterSpec(128, dati, 1, n));
        return c.doFinal(dati, 1 + n, dati.length - 1 - n);
    }

    private void scrivi(String id, byte[] dati) throws Exception {
        File tmp = new File(getFilesDir(), "archivio-" + id + ".tmp");
        FileOutputStream out = new FileOutputStream(tmp);
        try { out.write(avvolgi(dati)); out.getFD().sync(); } finally { out.close(); }
        if (!tmp.renameTo(fileArchivio(id))) throw new Exception("salvataggio non riuscito");
    }

    private byte[] leggiFile(String id) throws Exception {
        File f = fileArchivio(id);
        byte[] b = new byte[(int) f.length()];
        FileInputStream in = new FileInputStream(f);
        try {
            int letti = 0;
            while (letti < b.length) { int n = in.read(b, letti, b.length - letti); if (n < 0) break; letti += n; }
        } finally { in.close(); }
        return svolgi(b);
    }

    private static String risposta(boolean ok, String chiave, Object valore) {
        try {
            JSONObject o = new JSONObject().put("ok", ok);
            if (chiave != null) o.put(chiave, valore);
            return o.toString();
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    /** Secondi da aspettare prima di poter riprovare il PIN (0 = si può provare). */
    private long attesaResidua(String id) {
        long fino = prefs().getLong("bloccatoFino_" + id, 0);
        return Math.max(0, (fino - System.currentTimeMillis() + 999) / 1000);
    }

    private void azzeraTentativi(String id) {
        prefs().edit().putInt("sbagliati_" + id, 0).putLong("bloccatoFino_" + id, 0).apply();
    }

    // ===================== Impronta digitale =====================
    // La chiave dell'archivio aperto viene cifrata con una chiave del Keystore utilizzabile
    // solo dopo il riconoscimento dell'impronta. Il PIN resta sempre valido come alternativa.

    private FingerprintManager fm() { return (FingerprintManager) getSystemService(FINGERPRINT_SERVICE); }

    private boolean improntaPossibile() {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            FingerprintManager f = fm();
            return f != null && km != null && km.isKeyguardSecure()
                    && checkSelfPermission(Manifest.permission.USE_FINGERPRINT) == PackageManager.PERMISSION_GRANTED
                    && f.isHardwareDetected() && f.hasEnrolledFingerprints();
        } catch (Exception e) {
            return false;
        }
    }

    private SecretKey chiaveImpronta(String id, boolean nuova) throws Exception {
        String alias = "impronta_" + id;
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (nuova && ks.containsAlias(alias)) ks.deleteEntry(alias);
        if (!ks.containsAlias(alias)) {
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setUserAuthenticationRequired(true)
                    .build());
            return kg.generateKey();
        }
        return ((KeyStore.SecretKeyEntry) ks.getEntry(alias, null)).getSecretKey();
    }

    private void togliImpronta(String id) {
        prefs().edit().remove("impronta_" + id).apply();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias("impronta_" + id)) ks.deleteEntry("impronta_" + id);
        } catch (Exception ignored) { }
    }

    private void esitoImpronta(String stato, String messaggio, String dati) {
        js("window.improntaEsito && improntaEsito(" + JSONObject.quote(stato) + "," + JSONObject.quote(messaggio == null ? "" : messaggio)
                + "," + (dati == null ? "null" : JSONObject.quote(dati)) + ")");
    }

    private void ascoltaImpronta(final Cipher cifrario, final FingerprintManager.AuthenticationCallback cb) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (annullaImpronta != null) annullaImpronta.cancel();
                    annullaImpronta = new CancellationSignal();
                    fm().authenticate(new FingerprintManager.CryptoObject(cifrario), annullaImpronta, 0, cb, null);
                } catch (Exception e) {
                    esitoImpronta("errore", "Impronta non disponibile", null);
                }
            }
        });
    }

    private abstract class AscoltoImpronta extends FingerprintManager.AuthenticationCallback {
        @Override
        public void onAuthenticationFailed() { esitoImpronta("riprova", "Impronta non riconosciuta, riprova", null); }

        @Override
        public void onAuthenticationHelp(int codice, CharSequence aiuto) { esitoImpronta("aiuto", String.valueOf(aiuto), null); }

        @Override
        public void onAuthenticationError(int codice, CharSequence errore) {
            if (codice != FingerprintManager.FINGERPRINT_ERROR_CANCELED) esitoImpronta("errore", String.valueOf(errore), null);
        }
    }

    // ===================== Aprire altre app (calendario, sito) =====================

    private void apriEsterno(final Intent i) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    sceltaFileInCorso = true;   // l'archivio non si richiude per questo
                    startActivityForResult(i, RICHIESTA_CONDIVIDI);
                } catch (Exception e) {
                    sceltaFileInCorso = false;
                    js("alert('Non trovo un\\'app adatta su questo telefono.')");
                }
            }
        });
    }

    /**
     * Esegue codice nella pagina. Si può chiamare da qualsiasi thread: tutti i metodi della
     * WebView (anche getUrl) vanno usati solo sul thread principale, altrimenti l'app si chiude.
     */
    private void js(final String codice) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                String u = web.getUrl();
                if (u != null && !u.startsWith(ORIGINE)) return;
                web.evaluateJavascript(codice, null);
            }
        });
    }

    private void impostaLinguaVoce() {
        try {
            int r = voce.setLanguage(Locale.forLanguageTag(linguaVoce));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) voce.setLanguage(Locale.ITALIAN);
        } catch (Exception e) {
            voce.setLanguage(Locale.ITALIAN);
        }
    }

    /** Metodi chiamabili dal JavaScript come Android.leggi(...) / Android.ferma(). */
    private class Ponte {
        /** Lingua scelta nell'app: voce, dettatura e pulsanti dei messaggi. */
        @JavascriptInterface
        public void lingua(String tag, String prompt, String si, String no) {
            if (tag != null && tag.length() > 0) linguaVoce = tag;
            if (prompt != null && prompt.length() > 0) promptVoce = prompt;
            if (si != null && si.length() > 0) testoSi = si;
            if (no != null && no.length() > 0) testoNo = no;
            if (vocePronTa) impostaLinguaVoce();
        }

        /** Pronuncia una parola in italiano (glossario), qualunque sia la lingua dell'app. */
        @JavascriptInterface
        public void pronuncia(String testo) {
            if (!vocePronTa) return;
            voce.setLanguage(Locale.ITALIAN);
            voce.speak(testo, TextToSpeech.QUEUE_FLUSH, new Bundle(), "parola");
        }

        @JavascriptInterface
        public void leggi(String testo) {
            if (!vocePronTa) {
                js("letturaFinita(); alert('La lettura ad alta voce non è disponibile su questo telefono.')");
                return;
            }
            impostaLinguaVoce();
            Bundle p = new Bundle();
            voce.speak(testo, TextToSpeech.QUEUE_FLUSH, p, "cedolino");
        }

        @JavascriptInterface
        public void ferma() {
            if (voce != null) voce.stop();
        }

        // ---------- Archivio ----------

        // ---------- Profili ----------

        @JavascriptInterface
        public String profili() {
            String p = prefs().getString("profili", null);
            if (p == null) p = fileArchivio("io").exists() ? "[{\"id\":\"io\",\"nome\":\"Io\",\"icona\":\"🙂\"}]" : "[]";
            return p;
        }

        @JavascriptInterface
        public boolean salvaProfili(String json) {
            try {
                JSONArray a = new JSONArray(json);
                if (a.length() > 12) return false;
                JSONArray pulito = new JSONArray();
                for (int i = 0; i < a.length(); i++) {
                    JSONObject o = a.getJSONObject(i);
                    String id = o.getString("id"), nome = o.optString("nome", "").trim(), icona = o.optString("icona", "🙂");
                    if (!idValido(id) || nome.isEmpty() || nome.length() > 30 || icona.length() > 8) return false;
                    pulito.put(new JSONObject().put("id", id).put("nome", nome).put("icona", icona));
                }
                prefs().edit().putString("profili", pulito.toString()).apply();
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        // ---------- Archivio del profilo ----------

        @JavascriptInterface
        public boolean esisteArchivio(String id) { return idValido(id) && fileArchivio(id).exists(); }

        @JavascriptInterface
        public String archivioAperto() { return profiloAperto == null ? "" : profiloAperto; }

        @JavascriptInterface
        public String creaArchivio(String id, String pin, String dati) {
            synchronized (MainActivity.this) {
                try {
                    if (!idValido(id)) return risposta(false, "errore", "profilo");
                    if (fileArchivio(id).exists()) return risposta(false, "errore", "esiste");
                    if (!Cassaforte.pinValido(pin)) return risposta(false, "errore", "pin_non_valido");
                    Cassaforte.Sessione s = Cassaforte.nuovaSessione(pin);
                    scrivi(id, Cassaforte.chiudi(s, dati));
                    chiudiSessione();
                    sessione = s;
                    profiloAperto = id;
                    azzeraTentativi(id);
                    return risposta(true, null, null);
                } catch (Exception e) {
                    return risposta(false, "errore", "tecnico");
                }
            }
        }

        @JavascriptInterface
        public String apriArchivio(String id, String pin) {
            synchronized (MainActivity.this) {
                if (!idValido(id)) return risposta(false, "errore", "profilo");
                long attesa = attesaResidua(id);
                if (attesa > 0) return risposta(false, "attesa", attesa);
                try {
                    String[] testo = new String[1];
                    Cassaforte.Sessione s = Cassaforte.apri(pin, leggiFile(id), testo);
                    chiudiSessione();
                    sessione = s;
                    profiloAperto = id;
                    azzeraTentativi(id);
                    return risposta(true, "dati", testo[0]);
                } catch (Cassaforte.PinSbagliato e) {
                    int sbagliati = prefs().getInt("sbagliati_" + id, 0) + 1;
                    long blocco = 0;
                    if (sbagliati >= TENTATIVI_LIBERI) blocco = Math.min(3600, 30L << Math.min(7, sbagliati - TENTATIVI_LIBERI));
                    prefs().edit().putInt("sbagliati_" + id, sbagliati)
                            .putLong("bloccatoFino_" + id, System.currentTimeMillis() + blocco * 1000).apply();
                    try {
                        return new JSONObject().put("ok", false).put("errore", "pin_sbagliato")
                                .put("restanti", Math.max(0, TENTATIVI_LIBERI - sbagliati)).put("attesa", blocco).toString();
                    } catch (Exception x) { return risposta(false, "errore", "pin_sbagliato"); }
                } catch (Exception e) {
                    return risposta(false, "errore", "tecnico");
                }
            }
        }

        @JavascriptInterface
        public String salvaArchivio(String dati) {
            synchronized (MainActivity.this) {
                if (sessione == null || profiloAperto == null) return risposta(false, "errore", "chiuso");
                try {
                    scrivi(profiloAperto, Cassaforte.chiudi(sessione, dati));
                    return risposta(true, null, null);
                } catch (Exception e) {
                    return risposta(false, "errore", "tecnico");
                }
            }
        }

        @JavascriptInterface
        public void bloccaArchivio() { chiudiSessione(); }

        @JavascriptInterface
        public void cancellaArchivio(String id) {
            synchronized (MainActivity.this) {
                if (!idValido(id)) return;
                if (id.equals(profiloAperto)) chiudiSessione();
                //noinspection ResultOfMethodCallIgnored
                fileArchivio(id).delete();
                azzeraTentativi(id);
                togliImpronta(id);
            }
        }

        // ---------- Impronta ----------

        @JavascriptInterface
        public boolean improntaDisponibile() { return improntaPossibile(); }

        @JavascriptInterface
        public boolean improntaAttiva(String id) {
            return idValido(id) && prefs().getString("impronta_" + id, null) != null && improntaPossibile();
        }

        /** Attiva l'impronta per il profilo aperto: chiede di appoggiare il dito. */
        @JavascriptInterface
        public void attivaImpronta() {
            final String id = profiloAperto;
            final Cassaforte.Sessione s = sessione;
            if (id == null || s == null || !improntaPossibile()) { esitoImpronta("errore", "Impronta non disponibile", null); return; }
            try {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, chiaveImpronta(id, true));
                ascoltaImpronta(c, new AscoltoImpronta() {
                    @Override
                    public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult r) {
                        try {
                            Cipher cc = r.getCryptoObject().getCipher();
                            byte[] ct = cc.doFinal(s.chiave);
                            prefs().edit().putString("impronta_" + id, Base64.encodeToString(cc.getIV(), Base64.NO_WRAP)
                                    + ":" + Base64.encodeToString(ct, Base64.NO_WRAP)).apply();
                            esitoImpronta("attivata", "", null);
                        } catch (Exception e) {
                            esitoImpronta("errore", "Non sono riuscito ad attivare l'impronta", null);
                        }
                    }
                });
            } catch (Exception e) {
                esitoImpronta("errore", "Non sono riuscito ad attivare l'impronta", null);
            }
        }

        /** Apre l'archivio del profilo con l'impronta. */
        @JavascriptInterface
        public void sbloccaConImpronta(final String id) {
            String salvato = idValido(id) ? prefs().getString("impronta_" + id, null) : null;
            if (salvato == null || !improntaPossibile()) { esitoImpronta("errore", "Impronta non disponibile", null); return; }
            try {
                String[] parti = salvato.split(":");
                final byte[] iv = Base64.decode(parti[0], Base64.NO_WRAP), ct = Base64.decode(parti[1], Base64.NO_WRAP);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                try {
                    c.init(Cipher.DECRYPT_MODE, chiaveImpronta(id, false), new GCMParameterSpec(128, iv));
                } catch (KeyPermanentlyInvalidatedException e) {
                    // impronte del telefono cambiate: per sicurezza serve di nuovo il PIN
                    togliImpronta(id);
                    esitoImpronta("invalidata", "Le impronte del telefono sono cambiate: usa il PIN e riattiva l'impronta.", null);
                    return;
                }
                ascoltaImpronta(c, new AscoltoImpronta() {
                    @Override
                    public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult r) {
                        synchronized (MainActivity.this) {
                            try {
                                byte[] chiave = r.getCryptoObject().getCipher().doFinal(ct);
                                String[] testo = new String[1];
                                Cassaforte.Sessione s = Cassaforte.apriConChiave(chiave, leggiFile(id), testo);
                                java.util.Arrays.fill(chiave, (byte) 0);
                                chiudiSessione();
                                sessione = s;
                                profiloAperto = id;
                                azzeraTentativi(id);
                                esitoImpronta("aperto", "", testo[0]);
                            } catch (Exception e) {
                                esitoImpronta("errore", "Non sono riuscito ad aprire con l'impronta: usa il PIN.", null);
                            }
                        }
                    }
                });
            } catch (Exception e) {
                esitoImpronta("errore", "Impronta non disponibile: usa il PIN.", null);
            }
        }

        @JavascriptInterface
        public void annullaImpronta() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() { if (annullaImpronta != null) { annullaImpronta.cancel(); annullaImpronta = null; } }
            });
        }

        @JavascriptInterface
        public void disattivaImpronta(String id) { if (idValido(id)) togliImpronta(id); }

        // ---------- Aspetto ----------

        /** La pagina comunica il colore di sfondo del tema: barre di sistema in tinta. */
        @JavascriptInterface
        public void coloreBarre(String esadecimale, final boolean chiaro) {
            if (esadecimale == null || !esadecimale.matches("#[0-9a-fA-F]{6}")) return;
            final int c = Color.parseColor(esadecimale);
            runOnUiThread(new Runnable() {
                @Override
                public void run() { applicaBarre(c, chiaro); }
            });
        }

        // ---------- Domande a voce ----------

        /** Apre la dettatura del telefono (in italiano, preferibilmente senza internet). */
        @JavascriptInterface
        public void ascolta() {
            final Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, linguaVoce)
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, promptVoce)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        sceltaFileInCorso = true;
                        startActivityForResult(i, RICHIESTA_VOCE);
                    } catch (Exception e) {
                        sceltaFileInCorso = false;
                        js("window.risultatoVoce && risultatoVoce(null, 'nessuna')");
                    }
                }
            });
        }

        // ---------- Calendario e sito dell'assistente ----------

        /** Apre l'app Calendario con un promemoria già compilato (data AAAA-MM-GG, tutto il giorno). */
        @JavascriptInterface
        public void aggiungiAlCalendario(String titolo, String descrizione, String data) {
            try {
                String[] d = data.split("-");
                Calendar cal = Calendar.getInstance();
                cal.clear();
                cal.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]));
                long inizio = cal.getTimeInMillis();
                Intent i = new Intent(Intent.ACTION_INSERT).setData(CalendarContract.Events.CONTENT_URI)
                        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, inizio)
                        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, inizio + 24L * 3600 * 1000)
                        .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, true)
                        .putExtra(CalendarContract.Events.TITLE, titolo)
                        .putExtra(CalendarContract.Events.DESCRIPTION, descrizione);
                apriEsterno(i);
            } catch (Exception e) {
                js("alert('Non riesco ad aprire il calendario.')");
            }
        }

        /** Solo il sito dell'assistente: nessun altro indirizzo può essere aperto dalla pagina. */
        @JavascriptInterface
        public void apriAssistente(String url) {
            if (url == null || !url.startsWith("https://claude.ai/")) return;
            apriEsterno(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }

        // ---------- Condivisione (solo su richiesta dell'utente) ----------

        @JavascriptInterface
        public void condividiTesto(String titolo, String testo) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_SUBJECT, titolo);
            i.putExtra(Intent.EXTRA_TEXT, testo);
            apriCondivisione(i, "Condividi con…");
        }

        @JavascriptInterface
        public void condividiPdf(String nome, String base64) { condividiFile(nome, "application/pdf", base64); }

        /** Condivide un file preparato dalla pagina: PDF di riepilogo, CSV per Excel, backup cifrato. */
        @JavascriptInterface
        public void condividiFile(String nome, String tipo, String base64) {
            try {
                String est = nome.toLowerCase(Locale.ROOT).endsWith(".csv") ? ".csv"
                        : nome.toLowerCase(Locale.ROOT).endsWith(".cedolino") ? ".cedolino" : ".pdf";
                String mime = ".csv".equals(est) ? "text/csv" : ".cedolino".equals(est) ? "application/octet-stream" : "application/pdf";
                byte[] dati = Base64.decode(base64, Base64.DEFAULT);
                if (dati.length > 30 * 1024 * 1024) throw new Exception("troppo grande");
                String pulito = nome.replaceAll("[^\\p{L}\\p{N} ._-]", "").trim();
                if (!pulito.toLowerCase(Locale.ROOT).endsWith(est)) pulito = pulito + est;
                if (pulito.length() <= est.length()) pulito = "Documento" + est;
                File cartella = FileCondivisi.cartella(MainActivity.this);
                //noinspection ResultOfMethodCallIgnored
                cartella.mkdirs();
                pulisciCondivisi();
                File f = new File(cartella, pulito);
                FileOutputStream out = new FileOutputStream(f);
                try { out.write(dati); } finally { out.close(); }

                Uri uri = FileCondivisi.uriPer(f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.putExtra(Intent.EXTRA_SUBJECT, pulito.substring(0, pulito.length() - est.length()));
                i.setClipData(android.content.ClipData.newRawUri(pulito, uri));
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                apriCondivisione(i, "Condividi con…");
            } catch (Exception e) {
                js("alert('Non sono riuscito a preparare il file.')");
            }
        }

        // ---------- Spiegazioni aggiornate ----------

        /** Scarica il file delle conoscenze (solo https, max 300 KB). Non invia nessun dato. */
        @JavascriptInterface
        public void scaricaConoscenze(final String indirizzo) {
            if (indirizzo == null || !indirizzo.startsWith("https://")) return;
            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection con = null;
                    try {
                        con = (HttpURLConnection) new URL(indirizzo).openConnection();
                        con.setConnectTimeout(10000);
                        con.setReadTimeout(10000);
                        con.setUseCaches(false);
                        if (con.getResponseCode() != 200) throw new Exception("http " + con.getResponseCode());
                        InputStream in = con.getInputStream();
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n, tot = 0;
                        while ((n = in.read(buf)) > 0) {
                            tot += n;
                            if (tot > 300 * 1024) throw new Exception("troppo grande");
                            out.write(buf, 0, n);
                        }
                        in.close();
                        js("window.riceviConoscenze && riceviConoscenze(" + JSONObject.quote(out.toString("UTF-8")) + ")");
                    } catch (Exception e) {
                        js("window.riceviConoscenze && riceviConoscenze(null)");
                    } finally {
                        if (con != null) con.disconnect();
                    }
                }
            }).start();
        }

    }
}
