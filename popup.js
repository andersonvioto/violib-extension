document.addEventListener('DOMContentLoaded', () => {
    const loginView = document.getElementById('login-view');
    const saveView = document.getElementById('save-view');
    const feedback = document.getElementById('feedback');
    const btnSave = document.getElementById('btn-save');
    
    let currentBookData = null;

    // Verifica se já existe Token salvo
    chrome.storage.local.get(['violib_token'], function(result) {
        if (result.violib_token) {
            showView('save');
            checkAmazonPage();
        } else {
            showView('login');
        }
    });

    function showView(view) {
        loginView.classList.add('hidden');
        saveView.classList.add('hidden');
        if (view === 'login') loginView.classList.remove('hidden');
        if (view === 'save') saveView.classList.remove('hidden');
    }

    function showFeedback(msg, type) {
        feedback.textContent = msg;
        feedback.className = '';
        feedback.classList.add(`feedback-${type}`);
        setTimeout(() => feedback.classList.add('hidden'), 4000);
    }

    document.getElementById('btn-login').addEventListener('click', () => {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const btn = document.getElementById('btn-login');

        if (!email || !password) return showFeedback('Preencha os campos', 'error');

        btn.disabled = true;
        btn.textContent = 'Aguarde...';

        chrome.runtime.sendMessage({ action: 'LOGIN', credentials: { email, password } }, (response) => {
            btn.disabled = false;
            btn.textContent = 'Entrar';

            if (response && response.success) {
                showView('save');
                checkAmazonPage();
            } else {
                showFeedback(response?.error || 'Erro no login', 'error');
            }
        });
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
        chrome.storage.local.remove('violib_token', () => {
            showView('login');
            document.getElementById('book-preview').classList.add('hidden');
        });
    });

    function checkAmazonPage() {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs[0];
            const statusText = document.getElementById('status-text');

            if (tab.url && tab.url.includes('amazon.')) {
                statusText.textContent = "Lendo informações do livro...";
                
                // Pede ao content.js para extrair os dados
                chrome.tabs.sendMessage(tab.id, { action: "EXTRACT_BOOK_DATA" }, (response) => {
                    if (chrome.runtime.lastError || !response || (!response.title && !response.isbn)) {
                        statusText.textContent = "Não foi possível encontrar um livro nesta página.";
                        return;
                    }

                    // Livro encontrado! Atualiza Preview
                    currentBookData = response;
                    statusText.textContent = "Livro encontrado!";
                    
                    document.getElementById('book-preview').classList.remove('hidden');
                    document.getElementById('preview-title').textContent = response.title;
                    document.getElementById('preview-author').textContent = response.authors.join(', ');
                    if (response.coverImage) {
                        document.getElementById('preview-cover').src = response.coverImage;
                    }

                    btnSave.disabled = false;
                });

            } else {
                statusText.textContent = "Navegue até a página de um livro na Amazon para salvá-lo.";
            }
        });
    }

    btnSave.addEventListener('click', () => {
        if (!currentBookData) return;

        btnSave.disabled = true;
        btnSave.textContent = 'Salvando...';

        chrome.runtime.sendMessage({ action: 'SAVE_BOOK', bookData: currentBookData }, (response) => {
            if (response && response.success) {
                showFeedback('Livro salvo com sucesso!', 'success');
                btnSave.textContent = 'Salvo ✓';
            } else {
                showFeedback(response?.error || 'Erro ao salvar', 'error');
                btnSave.disabled = false;
                btnSave.textContent = 'Adicionar à Biblioteca';
            }
        });
    });
});