// $lib/stores/authStore.ts
import { writable } from 'svelte/store';
import { browser } from '$app/environment';
import { goto } from '$app/navigation';
import { isTokenValid, getToken, setToken, removeToken, apiGetMe, apiLogout, apiUpdateMe, onUnauthorized } from '$lib/services/api';

export interface AuthUser {
    id: string;
    email: string;
    nome?: string;
}

interface AuthState {
    user: AuthUser | null;
    isAuthenticated: boolean;
    isLoading: boolean;
}

const USER_KEY = 'auth_user';

function saveUser(user: AuthUser): void {
    if (!browser) return;
    try {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) {
        console.error('[authStore] Falha ao salvar usuário:', e);
    }
}

function loadUser(): AuthUser | null {
    if (!browser) return null;
    try {
        const saved = localStorage.getItem(USER_KEY);
        const user = saved ? JSON.parse(saved) : null;
        if (user?.id && user?.email) return user;
    } catch {
        // JSON corrompido: cai na limpeza abaixo
    }
    localStorage.removeItem(USER_KEY);
    return null;
}

function createAuthStore() {
    const { subscribe, set, update } = writable<AuthState>({
        user: null,
        isAuthenticated: false,
        isLoading: true
    });

    const signedOut: AuthState = { user: null, isAuthenticated: false, isLoading: false };

    function clearSession(): void {
        removeToken();
        localStorage.removeItem(USER_KEY);
        set(signedOut);
    }

    async function initialize(): Promise<void> {
        if (!browser) {
            set(signedOut);
            return;
        }

        if (!isTokenValid() || !getToken()) {
            clearSession();
            return;
        }

        const saved = loadUser();
        if (saved) {
            set({ user: saved, isAuthenticated: true, isLoading: false });
            return;
        }

        // Tem token mas não tem usuário salvo: busca no backend
        set({ user: null, isAuthenticated: true, isLoading: false });
        const res = await apiGetMe();
        if (res.data) {
            const user = { id: res.data.id, email: res.data.email, nome: res.data.nome };
            saveUser(user);
            set({ user, isAuthenticated: true, isLoading: false });
        } else if (res.status !== 0) {
            // status 0 = falha de rede: mantém autenticado sem usuário
            clearSession();
        }
    }

    function login(user: AuthUser, token: string): void {
        if (!browser) return;
        setToken(token);
        saveUser(user);
        set({ user, isAuthenticated: true, isLoading: false });
    }

    /**
     * Sai da conta. Por padrão revoga os tokens no backend (POST /users/logout)
     * antes de limpar a sessão local — best-effort: se falhar, limpa mesmo assim.
     */
    async function logout(redirectToHome: boolean = true, revogar: boolean = true): Promise<void> {
        if (!browser) return;
        if (revogar && getToken()) {
            try { await apiLogout(); } catch { /* best-effort */ }
        }
        clearSession();
        if (redirectToHome) await goto('/');
    }

    /**
     * PUT /users/me + atualização da store. Se o e-mail mudar, o backend devolve
     * um token novo (o antigo deixa de valer); apiUpdateMe já o grava.
     */
    async function atualizarConta(dados: Parameters<typeof apiUpdateMe>[0]) {
        const res = await apiUpdateMe(dados);
        if (res.data) {
            const { id, email, nome } = res.data;
            const user: AuthUser = { id, email, nome };
            saveUser(user);
            update(s => ({ ...s, user, isAuthenticated: true, isLoading: false }));
        }
        return res;
    }

    // 401 em qualquer requisição → limpa a store (não só o localStorage).
    // Não revoga no backend: o token já é inválido e a chamada daria outro 401.
    onUnauthorized(() => {
        const path = browser ? window.location.pathname : '/';
        void logout(!path.includes('/auth') && path !== '/', false);
    });

    initialize();

    return { subscribe, login, logout, atualizarConta };
}

export const authStore = createAuthStore();
