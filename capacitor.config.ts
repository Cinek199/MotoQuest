import type { CapacitorConfig } from "@capacitor/cli";

// Aplikacja jest wbudowana w APK (katalog out/ z `next build`).
// Brak server.url = brak zaleznosci od Vercela.
const config: CapacitorConfig = {
  appId: "pl.motoquest.app",
  appName: "MotoQuest",
  webDir: "out",
  server: {
    androidScheme: "https",
  },
};

export default config;
