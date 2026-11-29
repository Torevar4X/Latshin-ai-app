import React from 'react';
import { MobileAppContext, useMobileApp } from './MobileAppContext';
import { useMobileAppController, type MobileAppSimulatorProps } from './useMobileAppController';
import { AppHeader } from './shell/AppHeader';
import { BottomNav } from './shell/BottomNav';
import { ChatScreen } from './screens/ChatScreen';
import { ImagesScreen } from './screens/ImagesScreen';
import { ReelsScreen } from './screens/ReelsScreen';
import { InboxScreen } from './screens/InboxScreen';
import { ConversationDrawer } from './overlays/ConversationDrawer';
import { SettingsSheet } from './overlays/SettingsSheet';
import { SignedOutGate } from './overlays/SignedOutGate';
import { ReportModal } from './overlays/ReportModal';
import { DisclosureModal } from './overlays/DisclosureModal';
import { ImageLightbox } from './overlays/ImageLightbox';
import { VideoLightbox } from './overlays/VideoLightbox';
import { WalletSheet } from './overlays/WalletSheet';
import { SavePathModal } from './overlays/SavePathModal';
import { MiscOverlays } from './overlays/MiscOverlays';
import { NotificationPopup } from './overlays/NotificationPopup';

export type { MobileAppSimulatorProps };

function MobileAppShell() {
  const {
    isRtl,
    isStandaloneNative,
} = useMobileApp();
  return (
    <div className={isStandaloneNative ? 'w-full h-[100dvh]' : 'flex flex-col items-center justify-center p-4'}>
      {/* Device Container: Edge-to-Edge in Standalone Android APK, Glass Frame on Web */}
      <div 
        dir={isRtl ? 'rtl' : 'ltr'}
        className={
          isStandaloneNative
            ? `lt-app w-full h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] relative flex flex-col overflow-hidden text-slate-100 ${isRtl ? 'font-arabic' : 'font-sans'}`
            : `lt-app w-full max-w-[390px] h-[800px] rounded-[40px] p-2 ring-1 ring-white/10 shadow-2xl relative flex flex-col overflow-hidden text-slate-100 ${isRtl ? 'font-arabic' : 'font-sans'}`
        }
      >
        {!isStandaloneNative && (
          <>
            {/* Subtle top edge glass specular highlight */}
            <div className="absolute top-0 inset-x-12 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"></div>

            {/* Simulated Device Status Bar on Web Preview */}
            <div className="h-6 px-6 pt-1 flex items-center justify-between text-[13px] font-mono text-slate-400 select-none z-20">
              <span>10:42</span>
              <div className="w-16 h-3.5 bg-black/80 rounded-full border border-white/10 flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-blue-500/40"></div>
              </div>
              <div className="flex items-center gap-1.5">
                <span>5G</span>
                <span>94%</span>
              </div>
            </div>
          </>
        )}

        <AppHeader />

        {/* Content Body Based on Tab */}
        <div className="flex-1 overflow-hidden relative flex flex-col bg-transparent">
          <ChatScreen />
          <ImagesScreen />
          <ReelsScreen />
          <InboxScreen />
        </div>

        <BottomNav />
        <ConversationDrawer />
        <SettingsSheet />
        <SignedOutGate />
        <ReportModal />
        <DisclosureModal />
        <ImageLightbox />
        <VideoLightbox />
        <WalletSheet />
        <SavePathModal />
        <MiscOverlays />
        <NotificationPopup />
      </div>
    </div>
  );
}

export const MobileAppSimulator: React.FC<MobileAppSimulatorProps> = (props) => {
  const app = useMobileAppController(props);
  return (
    <MobileAppContext.Provider value={app}>
      <MobileAppShell />
    </MobileAppContext.Provider>
  );
};
