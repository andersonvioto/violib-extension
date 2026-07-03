/**
 * Configuração de Ambiente (Local vs Produção)
 * Troque a URL abaixo para o domínio HTTPS do seu servidor VPS na Hostinger
 * antes de compactar e enviar para as lojas.
 */
// const API_BASE_URL = 'http://127.0.0.1:3000/api'; // Ambiente Local de Testes
const API_BASE_URL = 'https://violab-api.onrender.com/api'; // Ambiente de Produção

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'LOGIN') {
        handleLogin(request.credentials).then(sendResponse);
        return true; 
    }

    if (request.action === 'SAVE_BOOK') {
        handleSaveBook(request.bookData).then(sendResponse);
        return true; 
    }
});

/**
 * Processa a autenticação do usuário
 */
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
        } else {
            return { success: false, error: data.error || 'Erro no login' };
        }
    } catch (error) {
        return { success: false, error: 'Falha na conexão com o servidor' };
    }
}

/**
 * Processa o salvamento do livro na base de dados
 */
async function handleSaveBook(book) {
    try {
        const storage = await chrome.storage.local.get(['violib_token']);
        const token = storage.violib_token;
        
        if (!token) {
            return { success: false, error: 'Não autenticado' };
        }

        const formData = new FormData();

        let finalTitle = book.title;
        if (book.subtitle) {
            finalTitle = finalTitle.endsWith(':') 
                ? `${finalTitle} ${book.subtitle}` 
                : `${finalTitle}: ${book.subtitle}`;
        }

        formData.append('title', finalTitle);
        formData.append('isbn', book.isbn || '');
        formData.append('publisher', book.publisher || '');
        formData.append('releaseYear', book.releaseYear || '');
        formData.append('edition', book.edition || '');
        
        const authorArray = book.authors && book.authors.length > 0 ? book.authors : ['Autor Desconhecido'];
        formData.append('authors', JSON.stringify(authorArray));
        formData.append('translators', JSON.stringify([]));
        formData.append('tags', JSON.stringify([]));
        formData.append('genres', JSON.stringify([]));
        formData.append('subgenres', JSON.stringify([]));

        if (book.coverImage) {
            try {
                const imgRes = await fetch(book.coverImage);
                const blob = await imgRes.blob();
                formData.append('coverImage', blob, 'cover_extension.jpg');
            } catch (e) {
                console.warn("Não foi possível transferir a imagem da capa", e);
            }
        }

        const saveRes = await fetch(`${API_BASE_URL}/books`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });

        if (saveRes.ok) {
            return { success: true };
        } else {
            const errData = await saveRes.json();
            return { success: false, error: errData.error || 'Erro ao salvar o livro' };
        }

    } catch (error) {
        return { success: false, error: 'Falha na conexão com o servidor' };
    }
}