import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { UIProvider, useUI } from './context/UIContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { SettingsProvider } from './context/SettingsContext';
import Loader from './components/Loader/Loader';
import CustomCursor from './components/CustomCursor/CustomCursor';
import './index.css';

function Toast() {
  const { toast } = useUI();
  return toast ? <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status">{toast.message}</div> : null;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <UIProvider>
        <SettingsProvider>
          <AuthProvider>
            <CartProvider>
              <Loader />
              <CustomCursor />
              <App />
              <Toast />
            </CartProvider>
          </AuthProvider>
        </SettingsProvider>
      </UIProvider>
    </BrowserRouter>
  </StrictMode>,
);
