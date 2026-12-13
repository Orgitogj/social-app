# LINKUP Brand Assets

## Brand palette

- Electric Indigo: `#635BFF`
- Vivid Violet: `#8B5CF6`
- Electric Cyan: `#22D3EE`
- Dark background: `#0B0D12`
- Light background: `#F7F8FA`
- Primary text on dark: `#F7F8FA`
- Primary text on light: `#12141A`
- Close Friends green: `#22C55E`
- Typeface: Plus Jakarta Sans

## Asset mapping

- `png/icon-1024.png`: iOS/general app icon.
- `png/adaptive-foreground-1024.png`: Android adaptive foreground.
- `png/adaptive-background-1024.png`: Android adaptive background.
- `png/monochrome-1024.png`: Android monochrome icon.
- `png/splash-logo-1024.png`: transparent native splash symbol.
- `png/splash-1080x1920.png`: full dark splash reference.
- `png/lockup-light.png` and `png/lockup-dark.png`: horizontal logo variants.

## Launch motion

Keep the native splash static. On the React Native launch surface, animate the two symbol pieces moving toward one another, connect them with a subtle pulse, reveal LINKUP, then fade into the destination selected by the existing startup/auth/deep-link coordinator. Target 0.8–1.2 seconds. When Reduced Motion is enabled, use a short opacity fade only. Run once per fresh process launch, not on ordinary foreground resume.

Preserve existing login, signup, verification, roles, protected routes, deep links, notifications and session restoration. Do not change bundle identifiers, URL schemes or authentication callbacks merely to apply the brand.
