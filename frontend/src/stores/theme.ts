import { create } from 'zustand';

type ThemeState = {
  dark: boolean;
  toggle: () => void;
};

export const useTheme = create<ThemeState>((set) => ({
  dark: document.documentElement.classList.contains('dark'),
  toggle: () =>
    set((state) => {
      const dark = !state.dark;
      document.documentElement.classList.toggle('dark', dark);
      localStorage.setItem('worksync-theme', dark ? 'dark' : 'light');
      return { dark };
    }),
}));
