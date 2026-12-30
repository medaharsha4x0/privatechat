export const MOTION_EASE = [0.16, 1, 0.3, 1] as const;

export const TRANSITION_FAST = {
  duration: 0.18,
  ease: MOTION_EASE,
};

export const TRANSITION_STANDARD = {
  duration: 0.42,
  ease: MOTION_EASE,
};

export const FADE_UP_VARIANTS = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: TRANSITION_STANDARD,
  },
};

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

export const BRAND_ASSETS = {
  vaultEditorial: '/src/assets/images/privacy_vault_editorial_1798636727024.jpg',
  avatarElena: '/src/assets/images/avatar_elena_1798636727254.jpg',
  avatarDavid: '/src/assets/images/avatar_david_1798636727571.jpg',
} as const;

export const THEME_STORAGE_KEY = 'privatechat-theme';
