import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  staticDirs: ['../public'],
  addons: ['@storybook/addon-essentials', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  viteFinal: async (viteConfig) => {
    const plugins = (viteConfig.plugins ?? []).flat().filter((p) => {
      if (!p || typeof p !== 'object' || !('name' in p)) return true;
      return !String(p.name).startsWith('vite-plugin-pwa');
    });
    return { ...viteConfig, plugins };
  },
};

export default config;
