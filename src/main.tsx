import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import './index.css';
import { AuthProvider } from '@/auth/AuthProvider';
import { ConfigErrorScreen } from '@/components/ConfigErrorScreen';
import { envResult } from '@/lib/env';
import { createAppRouter } from '@/routes';

const root = createRoot(document.getElementById('root')!);

if (!envResult.ok) {
  root.render(
    <StrictMode>
      <ConfigErrorScreen message={envResult.error} />
    </StrictMode>,
  );
} else {
  const router = createAppRouter();
  root.render(
    <StrictMode>
      <AuthProvider>
        <RouterProvider router={router} />
        <Toaster position="top-right" richColors closeButton toastOptions={{ duration: 4000 }} />
      </AuthProvider>
    </StrictMode>,
  );
}
