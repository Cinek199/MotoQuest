import { Capacitor, registerPlugin } from "@capacitor/core";

export type NativeLocationPoint = {
  accuracy: number | null;
  bearing: number | null;
  lat: number;
  lon: number;
  speed: number | null;
  timestamp: number;
};

type MotoQuestNativePlugin = {
  drainLocations(): Promise<{ points: NativeLocationPoint[] }>;
  enterPictureInPicture(): Promise<void>;
  startBackgroundTracking(): Promise<void>;
  setKeepScreenOn(options: { enabled: boolean }): Promise<void>;
  stopBackgroundTracking(): Promise<void>;
};

const MotoQuestNative = registerPlugin<MotoQuestNativePlugin>(
  "MotoQuestNative"
);

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export async function startNativeBackgroundTracking() {
  if (!isNativeAndroid()) {
    return false;
  }

  await MotoQuestNative.startBackgroundTracking();
  return true;
}

export async function setNativeKeepScreenOn(enabled: boolean) {
  if (!isNativeAndroid()) {
    return false;
  }

  try {
    await MotoQuestNative.setKeepScreenOn({ enabled });
  } catch (error) {
    console.error("Keep screen on error:", error);
  }

  return true;
}

export async function stopNativeBackgroundTracking() {
  if (!isNativeAndroid()) {
    return false;
  }

  try {
    await MotoQuestNative.stopBackgroundTracking();
  } catch (error) {
    console.error("Native background tracking stop error:", error);
  }

  return true;
}

export async function drainNativeLocations() {
  if (!isNativeAndroid()) {
    return [];
  }

  const result = await MotoQuestNative.drainLocations();
  return Array.isArray(result.points) ? result.points : [];
}

export async function enterNativePictureInPicture() {
  if (!isNativeAndroid()) {
    return false;
  }

  await MotoQuestNative.enterPictureInPicture();
  return true;
}
