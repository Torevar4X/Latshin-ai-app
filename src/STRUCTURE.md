# Latshin AI Architecture & Project Separation

This project is partitioned into two distinct, decoupled project domains within `/src`:

---

## 1. Web Admin Panel (`src/web-admin/`)
**Target Audience**: System Administrators, AI Engineers, Institute DevOps  
**Purpose**: Centralized command & control console for Latshin AI platform infrastructure.

### Key Capabilities & Files:
* `src/web-admin/AdminWebPanel.tsx`: Full administrative management suite.
* `src/web-admin/index.ts`: Public module export.
* **OpenRouter Live Key Vault**: Add, edit, remove, and live-test production API keys with failover priority (`/api/v1/auth/key` and `/api/v1/chat/completions`).
* **Live Free Models Registry**: Fetches, ranks, enables/disables public OpenRouter free models (e.g. LLaMA 3.3 70B, DeepSeek R1, Gemini 2.0 Flash) with automatic sequential fallback.
* **Persona & Identity Directives**: Configures strict model system prompt directives enforcing the identity of the **Latshin Academy of Technology** (أكاديمية لاتشين للتكنولوجيا).
* **Telemetry & Safety Moderation**: Moderation logs, user ban management, feature flags (kill switches), and live latency auditing.

---

## 2. Mobile AI Application (`src/app-ai/`)
**Target Audience**: End Users, Researchers, Students, Mobile App Clients (Android / iOS)  
**Purpose**: Conversational AI assistant client supporting bilingual modern Arabic RTL and English LTR.

### Key Capabilities & Files:
* `src/app-ai/MobileAppSimulator.tsx`: High-fidelity mobile simulator replicating the production Android client.
* `src/app-ai/index.ts`: Public module export.
* **Typography Engine & Font Styles**:
  * User messages: **IBM Plex Sans Arabic** / Cairo modern typography.
  * AI responses: **Alexandria Editorial** with generous reading line-height (`1.8`), bold headers, and syntax-highlighted code blocks.
  * In-settings font preset switcher (`خيارات أنماط الخطوط المفعلة`).
* **Chat Interaction UX**:
  * Dynamic auto-expanding multi-line textarea (expands up to 120px) preventing text truncation.
  * Seamless viewport auto-scrolling to the latest message when returning from other tabs or on conversation switch.
  * Tactile sound effects (`soundFx`) for sending and receiving messages.
* **Multimodal Studios**:
  * AI Image Studio (8K Studio, Photorealistic, Architectural sketches, 3D Octane).
  * AI Video Reels Studio (Camera orbits, motion strength, 9:16 vertical reels).
* **Tier Subscription Gating**:
  * Latshin Free ($0): Concise chat.
  * Latshin Pro ($10): 10 images + 5 reels/day.
  * Latshin Ultra ($19): 15 images + 10 reels/day.

---

## 3. Shared Utilities & Infrastructure
* `src/types/`: Universal TypeScript domain interfaces (`SubscriptionTier`, `ApiKey`, `Model`, `Message`, etc.).
* `src/utils/openRouterModels.ts`: Dynamic public registry loader and model ranker.
* `src/utils/audioEffects.ts`: Web Audio API synthesizer for delicate glassmorphic sound effects.
* `src/components/common/MarkdownMessage.tsx`: Rich markdown parser supporting code blocks, quotes, lists, and bold typography.
