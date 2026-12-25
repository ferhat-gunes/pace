import type { Preview } from '@storybook/react';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';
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
      }, [theme]);

      return (
        <MotionConfig reducedMotion="user">
          <LazyMotion features={domMax}>
            <div
              data-theme={theme}
              className="min-h-[260px] rounded-[var(--radius-xl)] p-6 text-[var(--text-primary)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                backgroundImage: 'var(--ambient-glow)',
              }}
            >
              <Story />
            </div>
          </LazyMotion>
        </MotionConfig>
      );
    },
  ],
};

export default preview;
