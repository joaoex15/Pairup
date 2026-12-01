import adapterAuto from '@sveltejs/adapter-auto';
import adapterNode from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { loadEnv } from 'vite';

// Origem da API (VITE_API_BASE) lida em tempo de build para liberar no CSP.
// loadEnv junta .env* com process.env (variáveis da Vercel entram por aqui).
const dev = process.env.NODE_ENV !== 'production';
const env = loadEnv(dev ? 'development' : 'production', process.cwd(), 'VITE_');

const origemDaApi = (() => {
    const url = env.VITE_API_BASE || env.VITE_API_URL || 'http://localhost:8080';
    try {
        return new URL(url).origin;
    } catch {
        return 'http://localhost:8080';
    }
})();

const fontesCss = 'https://fonts.googleapis.com';
const fontesArquivos = 'https://fonts.gstatic.com';

/** @type {import('@sveltejs/kit').Config} */
const config = {
    preprocess: vitePreprocess(),
    kit: {
        // Na Vercel (VERCEL=1 no build) usa o adapter-auto; fora dela (Docker) gera um
        // servidor Node em build/, iniciado com "node build".
        adapter: process.env.VERCEL ? adapterAuto() : adapterNode({ out: 'build' }),
        alias: {
            '$lib': 'src/lib',
            '$lib/*': 'src/lib/*'
        },
        // CSP com nonce/hash automático para os scripts inline do SvelteKit
        // (header nas páginas SSR, <meta> nas pré-renderizadas).
        csp: {
            mode: 'auto',
            directives: {
                'default-src': ['self'],
                'script-src': ['self'],
                // 'unsafe-inline' em estilo: atributos style={...} dinâmicos e transições do Svelte
                'style-src': ['self', 'unsafe-inline', fontesCss],
                'font-src': ['self', fontesArquivos],
                // Fotos vêm do Cloudflare R2 (domínio público/pré-assinado variável)
                'img-src': ['self', 'data:', 'blob:', 'https:', origemDaApi],
                // ws: no dev para o HMR do Vite
                'connect-src': ['self', origemDaApi, ...(dev ? ['ws:', 'wss:'] : [])],
                'frame-ancestors': ['none'],
                'base-uri': ['self'],
                // O login Google navega para a API (/oauth2/authorization/google)
                'form-action': ['self', origemDaApi],
                'object-src': ['none']
            }
        }
    }
};

export default config;
