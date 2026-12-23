import { isNativeShell } from '../api-origin.js';

export const cafeHref = (language, native = isNativeShell()) => `/maria-luisa/${native ? 'index.html' : ''}?lang=${encodeURIComponent(language)}`;
