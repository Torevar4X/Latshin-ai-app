import { createContext, useContext } from 'react';
import type { useMobileAppController } from './useMobileAppController';

export type MobileAppState = ReturnType<typeof useMobileAppController>;

export const MobileAppContext = createContext<MobileAppState | null>(null);

export function useMobileApp(): MobileAppState {
  const value = useContext(MobileAppContext);
  if (!value) throw new Error('useMobileApp must be used inside <MobileAppContext.Provider>');
  return value;
}
