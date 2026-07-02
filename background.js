/**
 * Configuração de Ambiente (Local vs Produção)
 * Troque a URL abaixo para o domínio HTTPS do seu servidor VPS na Hostinger
 * antes de compactar e enviar para as lojas.
 */
// const API_BASE_URL = 'http://127.0.0.1:3000/api'; // Ambiente Local de Testes
const API_BASE_URL = 'https://api.seudominio.com.br/api'; // Ambiente de Produção

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'LOGIN') {
        fetch(`${API_BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request.credentials)
        })
        .then(res => res.json().then(data => ({ status: res.status, data })))
        .then(result => {
            if (result.status === 200 && result.data.token) {
                chrome.storage.local.set({ violib_token: result.data.token });
                sendResponse({ success: true });
            } else {
                sendResponse({ success: false, error: result.data.error || 'Erro no login' });
            }
        })
        .catch(err => sendResponse({ success: false, error: 'Falha na conexão com o servidor' }));
        
        return true; 
    }

    if (request.action === 'SAVE_BOOK') {
        chrome.storage.local.get(['violib_token'], async function(result) {
            const token = result.violib_token;
            if (!token) return sendResponse({ success: false, error: 'Não autenticado' });

            try {
                const book = request.bookData;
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
                
                const formatAuthor = (name) => {
                    const parts = name.split(' ');
                    const lastName = parts.pop();
                    return `${parts.join(' ')} ${lastName}`; 
                };
                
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
                        console.warn("Não foi possível transferir imagem", e);
                    }
                }

                const saveRes = await fetch(`${API_BASE_URL}/books`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                });

                if (saveRes.ok) {
                    sendResponse({ success: true });
                } else {
                    const errData = await saveRes.json();
                    sendResponse({ success: false, error: errData.error || 'Erro ao salvar o livro' });
                }

            } catch (error) {
                sendResponse({ success: false, error: 'Falha na conexão com o servidor' });
            }
        });
        
        return true; 
    }
});