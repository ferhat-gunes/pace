import type { Preview } from '@storybook/react';
import { useEffect } from 'react';
import '../src/styles/base.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Tema',
      toolbar: {
        title: 'Tema',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Açık Tema', icon: 'sun' },
          { value: 'dark', title: 'Koyu Tema', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
  },
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme as 'light' | 'dark') ?? 'light';

      useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.body.style.backgroundColor = 'var(--bg-canvas)';
        document.body.style.color = 'var(--text-primary)';
      }, [theme]);

      return (
        <div
          data-theme={theme}
          className="min-h-[260px] rounded-none border border-[var(--border-control)] bg-[var(--bg-canvas)] p-6 text-[var(--text-primary)]"
        >
          <Story />
        </div>
      );
    },
  ],
};

export default preview;
