

```text
/
├── Read.md                        # This instruction file for AI agents
├── package.json                     # Root scripts & full-stack/Capacitor dependencies
├── server.ts                        # Express backend + Vite SSR/dev middleware (port 3000)
├── capacitor.config.ts              # Capacitor native config (appId: com.latshin.ai, webDir: dist)
├── metadata.json                    # App metadata & capabilities
├── .env.example                     # Required & optional environment variables
├── android/                         # Standalone native Android Gradle project (APK builds)
├── web-admin/                       # Standalone self-contained Web Admin Vite project
│   ├── package.json                 # Independent deps (react, lucide-react, recharts, tailwind v4)
│   ├── vite.config.ts               # Port 3001 dev server + /api proxy to backend
│   ├── .env.example                 # VITE_API_BASE_URL for static/separate hosting
│   └── src/                         # Complete standalone copy of admin UI, types, utils, services
├── public-site/                     # Public static site (own Vercel project): /auth/confirmed email landing + /auth/clerk-*.html Google sign-in bridge. Never link the Web Admin URL in emails.
├── supabase/                        # Supabase schema / SQL configuration
├── storage/                         # Server-side temporary/saved media artifacts
└── src/
    ├── App.tsx                      # Root state coordinator (Android App + Web Admin + /api calls)
    ├── main.tsx                     # React mount + Clerk/Auth wrapper
    ├── index.css                    # Tailwind CSS v4 + glassmorphic classes + KaTeX RTL/LTR styles
    ├── app-ai/
    │   ├── MobileAppSimulator.tsx   # Thin shell: provides MobileAppContext + lays out screens/overlays
    │   ├── useMobileAppController.tsx # ALL mobile state + handlers (returns the context value)
    │   ├── MobileAppContext.ts      # useMobileApp() hook used by every screen
    │   ├── shell/                   # AppHeader, BottomNav
    │   ├── screens/                 # ChatScreen, ImagesScreen, ReelsScreen, InboxScreen
    │   ├── overlays/                # Drawer, Settings, Wallet, lightboxes, modals
    │   └── components/
    │       ├── BarcodeScanner.tsx   # Camera / image-upload QR & barcode scanner (@zxing/library)
    │       ├── GeneratedVideoPlayer.tsx
    │       ├── NotebookResponseCard.tsx
    │       └── VideoHistoryCarousel.tsx
    ├── web-admin/
    │   ├── AdminWebPanel.tsx        # Main admin shell + RBAC security gate wrapper
    │   └── components/
    │       ├── AdminAccessGate.tsx  # Server-verified admin login gate (/api/admin/login)
    │       ├── StaffConsoleViews.tsx# Staff read-only Status & Subscribers + Self-Service Credentials
    │       ├── AnalyticsDashboard.tsx
    │       ├── ConversationInspectorModal.tsx
    │       ├── GlobalSearchModal.tsx
    │       ├── MediaApisManager.tsx # Higgsfield API key & presets configuration
    │       └── PaymentMethodsManager.tsx # Payment gateways + Mobile Card QR upload
    ├── components/
    │   ├── common/
    │   │   ├── MarkdownMessage.tsx  # Markdown + syntax code blocks + KaTeX LaTeX renderer
    │   │   ├── AuthModal.tsx
    │   │   └── ClerkAuthControls.tsx
    │   └── ui/
    ├── services/
    │   ├── higgsfieldApiService.ts  # Frontend -> /api/higgsfield/*, /api/admin/*, /api/media/*
    │   ├── higgsfieldVideoService.ts
    │   └── tempMediaCacheService.ts # IndexedDB binary cache for generated images/videos
    ├── utils/
    │   ├── billingPricing.ts        # Credit pricing constants & formatters
    │   ├── conversationSummarizer.ts# 15-message structured history-context builder
    │   ├── nativeAndroid.ts         # Capacitor runtime check + native Android fetch/API URL resolver
    │   ├── openRouterModels.ts      # Live free OpenRouter model loader & capability scorer
    │   ├── paymentLogoHelper.ts     # Preset SVGs + image/QR resize helpers
    │   ├── audioEffects.ts          # Subtle Web Audio tactile feedback
    │   ├── chatExport.ts            # Export conversations (DOCX / PDF / MD)
    │   └── videoMime.ts
    ├── data/
    │   └── mockData.ts              # Initial seed tiers, users, payment methods, persona prompt
    └── types/
        └── index.ts                 # Shared TypeScript interfaces
```

---

### Root Application (Full-Stack Dev & Native Android Sync)
```bash
npm install
npm run dev            # Vite on port 3000; /api is proxied to the Vercel backend
npm run lint           # TypeScript type-check (tsc --noEmit) — excludes android/ and web-admin/
npm run build          # Builds root SPA into dist/
npm run android:sync   # Builds dist/ and syncs web assets into android/app/src/main/assets/public
npm run android:open   # Opens android/ in Android Studio
npm run android:apk    # Builds dist/, syncs Capacitor, and builds debug APK via Gradle (requires JDK + Android SDK)
npm run build && npx cap sync android && (cd android && ./gradlew assembleRelease bundleRelease)  # Signed release APK + AAB (needs android/keystore.properties + android/app/latshin-release.jks — back them up!)
```

### Standalone Web Admin (`web-admin/`)
```bash
npm --prefix web-admin install
npm --prefix web-admin run dev    # Runs standalone admin UI on port 3001 (proxies /api -> localhost:3000)
npm --prefix web-admin run lint   # Independent TypeScript check inside web-admin/
npm --prefix web-admin run build  # Builds standalone admin bundle into web-admin/dist/
# Shortcuts from root: npm run admin:dev | npm run admin:build
```

---
