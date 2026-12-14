import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:phone` serves over https with a self-signed certificate, so an iPhone on the
// same Wi-Fi gets a secure page: sharing images and copying only work there.
export default defineConfig(({ mode }) => {
  const https = mode === 'phone';
  return {
    plugins: [react(), ...(https ? [basicSsl({ name: 'takar-dev' })] : [])],
    server: { port: https ? 5443 : 5175, host: true },
  };
});
