import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { backButton, mainButton } from './telegram';

/** Shows Telegram's native Back button on every screen except the home page. */
export function useTelegramBackButton() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (location.pathname === '/') return undefined;
    return backButton.show(() => {
      // Opened directly on a deep link -> there is no history to go back to.
      if (window.history.state?.idx > 0) navigate(-1);
      else navigate('/', { replace: true });
    });
  }, [location.pathname, navigate]);
}

/**
 * Drives Telegram's native Main button (bottom of the Mini App).
 * In a normal browser it does nothing — pages render their own button instead
 * (check `mainButton.available`).
 */
export function useTelegramMainButton({ text, onClick, visible = true, disabled = false, loading = false }) {
  const handler = useRef(onClick);
  handler.current = onClick;
  useEffect(() => {
    if (!visible || !text) return undefined;
    return mainButton.show({ text, disabled, loading, onClick: () => handler.current?.() });
  }, [text, visible, disabled, loading]);
}
