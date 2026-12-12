package it.cedolino.spiegato;

import java.nio.charset.Charset;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Cifratura dell'archivio con il PIN (Java puro, nessuna dipendenza da Android,
 * così si può provare anche sul computer).
 *
 * Formato:  "CED1" | iterazioni (4 byte) | sale (16) | iv (12) | testo cifrato AES-256-GCM
 * La chiave nasce dal PIN con PBKDF2. Un PIN sbagliato fa fallire il controllo GCM:
 * non serve salvare il PIN né un suo hash.
 */
final class Cassaforte {

    static final int ITERAZIONI = 150_000;
    private static final byte[] MAGIA = {'C', 'E', 'D', '1'};
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final SecureRandom CASO = new SecureRandom();

    /** Chiave e sale di una sessione aperta: permettono di salvare senza richiedere il PIN. */
    static final class Sessione {
        final byte[] chiave;
        final byte[] sale;
        final int iterazioni;

        Sessione(byte[] chiave, byte[] sale, int iterazioni) {
            this.chiave = chiave;
            this.sale = sale;
            this.iterazioni = iterazioni;
        }

        void cancella() { Arrays.fill(chiave, (byte) 0); }
    }

    static final class PinSbagliato extends Exception { }

    private Cassaforte() { }

    static Sessione nuovaSessione(String pin) throws Exception {
        byte[] sale = new byte[16];
        CASO.nextBytes(sale);
        return new Sessione(deriva(pin, sale, ITERAZIONI), sale, ITERAZIONI);
    }

    static byte[] chiudi(Sessione s, String testo) throws Exception {
        byte[] iv = new byte[12];
        CASO.nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(s.chiave, "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD(MAGIA);
        byte[] cifrato = c.doFinal(testo.getBytes(UTF8));

        byte[] out = new byte[4 + 4 + 16 + 12 + cifrato.length];
        int p = 0;
        System.arraycopy(MAGIA, 0, out, p, 4); p += 4;
        out[p++] = (byte) (s.iterazioni >>> 24); out[p++] = (byte) (s.iterazioni >>> 16);
        out[p++] = (byte) (s.iterazioni >>> 8);  out[p++] = (byte) s.iterazioni;
        System.arraycopy(s.sale, 0, out, p, 16); p += 16;
        System.arraycopy(iv, 0, out, p, 12); p += 12;
        System.arraycopy(cifrato, 0, out, p, cifrato.length);
        return out;
    }

    /** Apre con una chiave già derivata (sblocco con impronta): niente PIN. */
    static Sessione apriConChiave(byte[] chiave, byte[] dati, String[] testo) throws Exception {
        if (dati.length < 4 + 4 + 16 + 12 + 16 || !Arrays.equals(Arrays.copyOfRange(dati, 0, 4), MAGIA))
            throw new IllegalArgumentException("archivio non valido");
        int iter = ((dati[4] & 0xff) << 24) | ((dati[5] & 0xff) << 16) | ((dati[6] & 0xff) << 8) | (dati[7] & 0xff);
        byte[] sale = Arrays.copyOfRange(dati, 8, 24);
        byte[] iv = Arrays.copyOfRange(dati, 24, 36);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(chiave, "AES"), new GCMParameterSpec(128, iv));
            c.updateAAD(MAGIA);
            testo[0] = new String(c.doFinal(dati, 36, dati.length - 36), UTF8);
        } catch (javax.crypto.AEADBadTagException e) {
            throw new PinSbagliato();
        }
        return new Sessione(chiave.clone(), sale, iter);
    }

    /** Restituisce la sessione aperta e il testo in chiaro (in testo[0]). */
    static Sessione apri(String pin, byte[] dati, String[] testo) throws Exception {
        if (dati.length < 4 + 4 + 16 + 12 + 16 || !Arrays.equals(Arrays.copyOfRange(dati, 0, 4), MAGIA))
            throw new IllegalArgumentException("archivio non valido");
        int iter = ((dati[4] & 0xff) << 24) | ((dati[5] & 0xff) << 16) | ((dati[6] & 0xff) << 8) | (dati[7] & 0xff);
        if (iter < 10_000 || iter > 10_000_000) throw new IllegalArgumentException("archivio non valido");
        byte[] sale = Arrays.copyOfRange(dati, 8, 24);
        byte[] iv = Arrays.copyOfRange(dati, 24, 36);
        byte[] chiave = deriva(pin, sale, iter);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(chiave, "AES"), new GCMParameterSpec(128, iv));
            c.updateAAD(MAGIA);
            testo[0] = new String(c.doFinal(dati, 36, dati.length - 36), UTF8);
        } catch (javax.crypto.AEADBadTagException e) {
            Arrays.fill(chiave, (byte) 0);
            throw new PinSbagliato();
        }
        return new Sessione(chiave, sale, iter);
    }

    static boolean pinValido(String pin) {
        return pin != null && pin.matches("\\d{4,6}");
    }

    private static byte[] deriva(String pin, byte[] sale, int iterazioni) throws Exception {
        if (!pinValido(pin)) throw new IllegalArgumentException("PIN non valido");
        PBEKeySpec spec = new PBEKeySpec(pin.toCharArray(), sale, iterazioni, 256);
        try {
            // PBKDF2WithHmacSHA1 è disponibile da Android 6 in poi
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA1").generateSecret(spec).getEncoded();
        } finally {
            spec.clearPassword();
        }
    }
}
