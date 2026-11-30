import type { NextConfig } from "next";

// MotoQuest offline: cala aplikacja jest eksportowana statycznie do `out/`
// i pakowana w APK (Capacitor). Bez PWA, bez serwera.
const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Dysk F: (exFAT) zwraca EISDIR przy readlink - wylaczamy rozwiazywanie symlinkow.
  webpack: (config) => {
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
