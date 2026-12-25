import { registerSW } from 'virtual:pwa-register';
import { ThemeProvider } from '@/app/ThemeProvider';
import { router } from '@/app/router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import '@/styles/base.css';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    toast('Yeni sürüm hazır', {
      duration: Number.POSITIVE_INFINITY,
      action: {
        label: 'Yenile',
        onClick: () => void updateSW(true),
      },
    });
  },
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
