package it.cedolino.spiegato;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Espone in sola lettura i PDF di riepilogo che l'utente decide di condividere.
 * Non è esportato: un'altra app può leggere un file solo con il permesso temporaneo
 * che le diamo noi nel momento della condivisione. Nessun altro file è raggiungibile.
 */
public class FileCondivisi extends ContentProvider {

    static final String AUTORITA = "it.cedolino.spiegato.condivisi";

    static File cartella(android.content.Context ctx) {
        return new File(ctx.getCacheDir(), "condivisi");
    }

    static Uri uriPer(File f) {
        return Uri.parse("content://" + AUTORITA + "/" + Uri.encode(f.getName()));
    }

    private File fileDi(Uri uri) throws FileNotFoundException {
        String nome = uri.getLastPathSegment();
        if (nome == null || nome.contains("/") || nome.contains("..")) throw new FileNotFoundException();
        File base = cartella(getContext());
        File f = new File(base, nome);
        try {
            if (!f.getCanonicalPath().startsWith(base.getCanonicalPath() + File.separator)) throw new FileNotFoundException();
        } catch (java.io.IOException e) {
            throw new FileNotFoundException();
        }
        if (!f.exists()) throw new FileNotFoundException();
        return f;
    }

    @Override
    public boolean onCreate() { return true; }

    @Override
    public String getType(Uri uri) {
        String n = String.valueOf(uri.getLastPathSegment()).toLowerCase(java.util.Locale.ROOT);
        return n.endsWith(".csv") ? "text/csv" : n.endsWith(".cedolino") ? "application/octet-stream" : "application/pdf";
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        if (!"r".equals(modo)) throw new SecurityException("sola lettura");
        return ParcelFileDescriptor.open(fileDi(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] proiezione, String sel, String[] args, String ordine) {
        try {
            File f = fileDi(uri);
            MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
            c.addRow(new Object[]{f.getName(), f.length()});
            return c;
        } catch (FileNotFoundException e) {
            return null;
        }
    }

    @Override
    public Uri insert(Uri uri, ContentValues v) { throw new UnsupportedOperationException(); }

    @Override
    public int delete(Uri uri, String s, String[] a) { return 0; }

    @Override
    public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
