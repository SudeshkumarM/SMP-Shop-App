import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { CartProvider } from './context/CartContext';
import AppRoutes from './routes/AppRoutes';
import SmpSplashOverlay from './components/common/SmpSplashOverlay';

const AppShell = () => {
  const { splash } = useAuth();

  return (
    <>
      <SmpSplashOverlay visible={splash?.visible} label={splash?.label} />
      <AppRoutes />
    </>
  );
};

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <PwaProvider>
            <CartProvider>
              <AppShell />
            </CartProvider>
          </PwaProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
