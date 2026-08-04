/**
 * Configuração de Ambiente (Local vs Produção)
 * Troque a URL abaixo para o domínio HTTPS do seu servidor VPS na Hostinger
 * antes de compactar e enviar para as lojas.
 */
//const API_BASE_URL = 'http://127.0.0.1:3000/api'; // Ambiente Local de Testes
const API_BASE_URL = 'https://violab-api.onrender.com/api'; // Ambiente de Produção

// Ícone Inteligente: Habilita/Desabilita conforme o site
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (tab.url) updateIconState(tabId, tab.url);
});

chrome.tabs.onActivated.addListener(activeInfo => {
    chrome.tabs.get(activeInfo.tabId, (tab) => {
        if (tab && tab.url) updateIconState(tab.id, tab.url);
    });
});

function updateIconState(tabId, url) {
    const isSupported = url.match(/amazon\.(com|com\.br)/) || 
                        url.includes('panini.com.br') || 
                        url.includes('estantevirtual.com.br');
    
    if (isSupported) chrome.action.enable(tabId);
    else chrome.action.disable(tabId);
}

// Comunicação
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'LOGIN') {
        handleLogin(request.credentials).then(sendResponse);
        return true;
    }
    if (request.action === 'VERIFY_TOKEN') {
        verifyToken(request.token).then(sendResponse);
        return true;
    }
    if (request.action === 'SAVE_BOOK') {
        handleSaveBook(request.bookData).then(sendResponse);
        return true;
    }
});

async function verifyToken(token) {
    try {
        const res = await fetch(`${API_BASE_URL}/users/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return { valid: res.ok };
    } catch (e) { return { valid: true }; }
}

async function handleLogin(credentials) {
    try {
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(credentials)
        });
        const data = await res.json();
        if (res.ok && data.token) {
            await chrome.storage.local.set({ violib_token: data.token });
            return { success: true };
        }
        return { success: false, error: data.error || 'Erro no login' };
    } catch (e) { return { success: false, error: 'Falha na conexão' }; }
}

async function handleSaveBook(book) {
    try {
        const storage = await chrome.storage.local.get(['violib_token']);
        if (!storage.violib_token) return { success: false, error: 'Não autenticado' };

        const formData = new FormData();
        let finalTitle = book.title;
        
        if (book.subtitle) {
            finalTitle = finalTitle.endsWith(':') ? `${finalTitle} ${book.subtitle}` : `${finalTitle}: ${book.subtitle}`;
        }

        formData.append('title', finalTitle);
        formData.append('isbn', book.isbn || '');
        formData.append('publisher', book.publisher || '');
        formData.append('releaseYear', book.releaseYear || '');
        formData.append('edition', book.edition || '');
        formData.append('authors', JSON.stringify(book.authors || ['Autor Desconhecido']));
        formData.append('translators', JSON.stringify([]));
        formData.append('tags', JSON.stringify([]));
        formData.append('genres', JSON.stringify([]));
        formData.append('subgenres', JSON.stringify([]));

        // Bloco protegido: garante que falhas na imagem não impeçam o salvamento do livro
        if (book.selectedCover) {
            try {
                const imgRes = await fetch(book.selectedCover);
                if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status}`);
                const blob = await imgRes.blob();
                formData.append('coverImage', blob, 'cover.jpg');
            } catch (err) {
                console.warn('Erro ao baixar a capa na extensão (CORS ou rede).', err);
                formData.append('coverUrl', book.selectedCover);
            }
        }

        const saveRes = await fetch(`${API_BASE_URL}/books`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${storage.violib_token}` },
            body: formData
        });

        return saveRes.ok ? { success: true } : { success: false, error: 'Erro no servidor' };
    } catch (e) { 
        return { success: false, error: 'Falha na conexão com o servidor' }; 
    }
}