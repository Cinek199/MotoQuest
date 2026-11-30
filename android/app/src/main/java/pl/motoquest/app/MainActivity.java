package pl.motoquest.app;

import android.Manifest;
import android.graphics.Color;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MotoQuestNativePlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        // Ekran nie gasnie tylko podczas wyprawy - steruje tym WebView (Wake Lock).
        setAppVisible(true);

        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(
                this,
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                2307
            );
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        setAppVisible(true);
    }

    @Override
    public void onDestroy() {
        // Calkowite zamkniecie aplikacji (Wstecz / zamkniecie) = koniec pracy w tle.
        if (isFinishing()) {
            stopService(new android.content.Intent(this, BackgroundLocationService.class));
        }
        super.onDestroy();
    }

    @Override
    public void onPause() {
        setAppVisible(false);
        super.onPause();
    }

    private void setAppVisible(boolean visible) {
        getSharedPreferences(BackgroundLocationService.PREFERENCES, MODE_PRIVATE)
            .edit()
            .putBoolean(BackgroundLocationService.APP_VISIBLE_KEY, visible)
            .apply();
    }
}
