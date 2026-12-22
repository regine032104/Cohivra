import java.io.OutputStream;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.HexFormat;
import java.util.jar.JarFile;

// Read every payload entry to force JAR signature verification.
class VerifyBundle {
    public static void main(String[] args) throws Exception {
        String pin = System.getenv("COHIVRA_UPLOAD_SHA256");
        if (pin == null || !pin.replace(":", "").matches("[A-Fa-f0-9]{64}"))
            throw new IllegalArgumentException("Set COHIVRA_UPLOAD_SHA256 to the Play upload certificate SHA-256 fingerprint.");
        try (var jar = new JarFile(Path.of(args[0]).toFile(), true)) {
            if (jar.getEntry("base/manifest/AndroidManifest.xml") == null || jar.getEntry("BundleConfig.pb") == null)
                throw new IllegalArgumentException("Expected an Android App Bundle.");
            for (var entry : java.util.Collections.list(jar.entries())) {
                if (entry.isDirectory() || entry.getName().startsWith("META-INF/")) continue;
                try (var in = jar.getInputStream(entry)) { in.transferTo(OutputStream.nullOutputStream()); }
                var signers = entry.getCodeSigners();
                if (signers == null || signers.length != 1) throw new SecurityException("Unsigned or unexpected signer count.");
                var cert = (X509Certificate) signers[0].getSignerCertPath().getCertificates().get(0);
                cert.checkValidity();
                var fingerprint = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()));
                if (cert.getSubjectX500Principal().getName().contains("CN=Android Debug") ||
                    !fingerprint.equalsIgnoreCase(pin.replace(":", ""))) throw new SecurityException("Upload certificate mismatch.");
            }
        }
        System.out.println("Verified Android bundle signature against the upload certificate.");
    }
}
