const fs = require("fs");
const path = require("path");

const repo = "C:\\Users\\marci\\Desktop\\motoquest-app";
const pluginPath = path.join(repo, "android", "app", "src", "main", "java", "pl", "motoquest", "app", "MotoQuestNativePlugin.java");
let source = fs.readFileSync(pluginPath, "utf8");

source = source.replace(
  `import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;`,
  `import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;`
);

source = source.replace(
  `@CapacitorPlugin(name = "MotoQuestNative")
public class MotoQuestNativePlugin extends Plugin {
    @PluginMethod
    public void startBackgroundTracking(PluginCall call) {
        if (
            ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            call.reject("LOCATION_PERMISSION_REQUIRED");
            return;
        }

        Intent intent = new Intent(getContext(), BackgroundLocationService.class);
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }`,
  `@CapacitorPlugin(
    name = "MotoQuestNative",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        )
    }
)
public class MotoQuestNativePlugin extends Plugin {
    @PluginMethod
    public void startBackgroundTracking(PluginCall call) {
        if (!hasLocationPermission()) {
            requestPermissionForAlias("location", call, "locationPermissionCallback");
            return;
        }

        startTrackingService(call);
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        if (!hasLocationPermission()) {
            call.reject("LOCATION_PERMISSION_REQUIRED");
            return;
        }

        startTrackingService(call);
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private void startTrackingService(PluginCall call) {
        Intent intent = new Intent(getContext(), BackgroundLocationService.class);
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }`
);

fs.writeFileSync(pluginPath, source, "utf8");

const changelogPath = path.join(repo, "docs", "CHANGELOG.md");
let changelog = fs.readFileSync(changelogPath, "utf8");
const line = "- Dodano natywna prosbe o uprawnienie lokalizacji dla Android background GPS.";
if (!changelog.includes(line)) {
  changelog = changelog.replace(
    "# 1.4 - Android background tracking control - 2026-06-23\r\n\r\n",
    "# 1.4 - Android background tracking control - 2026-06-23\r\n\r\n" + line + "\r\n"
  );
}
fs.writeFileSync(changelogPath, changelog, "utf8");
