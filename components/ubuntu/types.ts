export type UbuntuAppId =
  | 'files'
  | 'terminal'
  | 'editor'
  | 'calculator'
  | 'browser'
  | 'monitor'
  | 'settings'
  | 'trash';

export type UbuntuWallpaperId = 'aubergine' | 'midnight' | 'jammy' | 'amber';

export interface UbuntuWindowState {
  id: string;
  appId: UbuntuAppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  maximized: boolean;
  zIndex: number;
  initialPath?: string;
  initialFilePath?: string;
  initialUrl?: string;
}

export interface UbuntuDesktopPrefs {
  wallpaper: UbuntuWallpaperId;
  gnomeDark: boolean;
  showDesktopIcons: boolean;
  showHiddenFiles: boolean;
  compactDock: boolean;
  wifiEnabled: boolean;
  volume: number;
  brightness: number;
}

export const DEFAULT_UBUNTU_PREFS: UbuntuDesktopPrefs = {
  wallpaper: 'aubergine',
  gnomeDark: true,
  showDesktopIcons: true,
  showHiddenFiles: false,
  compactDock: false,
  wifiEnabled: true,
  volume: 78,
  brightness: 100,
};

export interface ClipboardItemState {
  mode: 'copy' | 'cut';
  path: string;
  name: string;
}
