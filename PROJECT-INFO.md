# Latshin AI — معلومات المشروع (تطبيق الهاتف)

تاريخ التصدير: 2026-11-29

## التطبيق
| البند | القيمة |
| :--- | :--- |
| اسم الحزمة (Package / Bundle ID) | `com.latshin.ai` |
| الإصدار الحالي | 1.8 (versionCode 10) |
| رابط العودة للتطبيق (Deep link) | `com.latshin.ai://auth-callback` |
| التقنية | React + TypeScript + Vite + Tailwind CSS + Capacitor (أندرويد) |

## Supabase (قاعدة البيانات والحسابات)
| البند | القيمة |
| :--- | :--- |
| رابط المشروع (Project URL) | https://wlpqehameiwulhogblnk.supabase.co |
| معرّف المشروع (Project ref) | `wlpqehameiwulhogblnk` |
| لوحة التحكم | https://supabase.com/dashboard/project/wlpqehameiwulhogblnk |
| المفتاح العام (anon key) | موجود في ملف `.env.local` المرفق (عام بطبيعته، آمن داخل التطبيق) |
| ملفات قاعدة البيانات | مجلد `supabase/` (migrations + قوالب البريد) |

## Clerk (تسجيل Google + رمز تأكيد البريد)
| البند | القيمة |
| :--- | :--- |
| النسخة | تطوير (Development) — `gentle-macaw-1130.clerk.accounts.dev` |
| المفتاح العام (Publishable key) | موجود في `.env.local` المرفق |
| لوحة التحكم | https://dashboard.clerk.com |
| ملاحظة | يجب إبقاء Bot sign-up protection **مطفأ** (يفشل داخل WebView) |

## الخادم والمواقع
| البند | الرابط |
| :--- | :--- |
| الخادم + لوحة الإدارة (Vercel: latshin-webadmin) | https://latshin-webadmin.vercel.app/ |
| الموقع العام (Vercel: latshin-ai) | https://latshin-ai.vercel.app |

## الأسرار — غير موجودة في هذا الملف عمداً 🔒
هذه القيم سرية ولا يحتاجها تطبيق الهاتف نفسه. مكانها:
| المتغير | مكانه |
| :--- | :--- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API، و Vercel (latshin-webadmin) → Environment Variables |
| `ADMIN_SUPER_CODE`, `ADMIN_STAFF_CODE` | Vercel (latshin-webadmin) → Environment Variables |
| `CLERK_SECRET_KEY` | Clerk Dashboard → API Keys، و Vercel (latshin-webadmin) |
| `CRON_SECRET`, `AUTH_SITE_URL` | Vercel (latshin-webadmin) |
| مفاتيح OpenRouter | قاعدة بيانات Supabase (تُدار من لوحة الإدارة → API Key Vault) |
| مفتاح توقيع أندرويد `latshin-release.jks` + `keystore.properties` | على جهازك فقط: `android/app/` و `android/` — **احتفظ بنسخة احتياطية آمنة منفصلة** |

## التشغيل والبناء
```bash
npm install
npm run dev          # تشغيل على http://localhost:3000
npm run build        # بناء الويب
npx cap sync android # نسخ البناء لمشروع أندرويد
# نسخة موقّعة (تحتاج ملفي التوقيع أعلاه):
cd android && ./gradlew assembleRelease bundleRelease
```
تفاصيل المعمارية الكاملة في `AGENTS.md`.
