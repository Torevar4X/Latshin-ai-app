import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import App from './App.tsx';
import './index.css';
import { installNativeApiFetchBridge } from './utils/nativeAndroid';
import { installAuthFetch, installNativeAuthListener, installWebClerkAuthListener } from './services/account';

installNativeApiFetchBridge();
installAuthFetch();
const onAuthError = (message: string) => window.dispatchEvent(new CustomEvent('latshin:auth-error', { detail: message }));
installNativeAuthListener(onAuthError);
installWebClerkAuthListener(onAuthError);

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')!).render(
  PUBLISHABLE_KEY ? (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      afterSignOutUrl="/"
      appearance={{
        elements: {
          dividerRow: { display: 'none' },
          form: { display: 'none' },
          formContainer: { display: 'none' },
          alternativeMethods: { display: 'none' },
          footerAction: { display: 'none' },
        },
      }}
    >
      <App />
    </ClerkProvider>
  ) : (
    <App />
  )
);
