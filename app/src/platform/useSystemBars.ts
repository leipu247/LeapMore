import { useLayoutEffect } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { nativeSettings } from './settings';

// Match the visible edge, including when the 3D background has its own theme.
function statusBackground(path: string, scene: string, dark: boolean, surface: string) {
  if (path === '/home') return dark ? '#0b1c33' : '#c2e0f8';
  if ((path === '/login' || path === '/welcome') && window.innerHeight > 640) return dark ? '#0d1b30' : '#adcee9';
  if (path === '/climate') return dark ? '#101e30' : '#dceaf3';
  if (path !== '/appearance') return surface;
  if (dark) return '#101a2b';
  if (scene === '2d') return '#e8eff5';
  return scene === 'studio' ? '#e9edf2' : '#cfdae8';
}

// Match .app-dialog::backdrop on Android versions where Capacitor pads
// the status bar outside the WebView. Floating preset menus have no scrim.
function underBackdrop(hex: string, sheets: number) {
  if (!sheets) return hex;
  const transmission = .7 ** sheets;
  return '#' + [9, 31, 55].map((channel, i) => {
    const background = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(channel + (background - channel) * transmission).toString(16).padStart(2, '0');
  }).join('');
}

export function useSystemBars(platform: string, path: string, scene: string, dark: boolean, nightSky: boolean) {
  const bottom = dark ? '#101e30' : '#dceaf3';
  const darkStatus = path === '/appearance' ? nightSky : dark;
  const top = statusBackground(path, scene, darkStatus, bottom);
  useLayoutEffect(() => {
    document.documentElement.dataset.platform = platform;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', top);
    if (!Capacitor.isNativePlatform()) return;
    if (platform === 'android') {
      let previous = -1;
      const update = () => {
        const sheets = document.querySelectorAll('dialog.app-dialog[open]:not(.anchored-dialog)').length;
        if (sheets === previous) return;
        previous = sheets;
        void nativeSettings.setSystemBarAppearance({
          dark, darkStatus, top: underBackdrop(top, sheets), bottom: dark && sheets ? '#202831' : bottom,
        }).catch(() => {});
      };
      const observer = new MutationObserver(update);
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
      update();
      return () => observer.disconnect();
    } else if (platform === 'ios') {
      void SystemBars.setStyle({ style: darkStatus ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
    }
  }, [platform, dark, darkStatus, top, bottom]);
}
