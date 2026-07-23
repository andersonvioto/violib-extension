document.addEventListener('DOMContentLoaded', () => {
    // Uso do '?.' (Optional Chaining) para prevenir que o script quebre 
    // caso o Chrome carregue html parcial por problema de cache.
    const loginView = document.getElementById('login-view');
    const saveView = document.getElementById('save-view');
    const feedback = document.getElementById('feedback');
    const btnSave = document.getElementById('btn-save');
    const statusText = document.getElementById('status-text');
    const loginForm = document.getElementById('login-form');
    const btnLogin = document.getElementById('btn-login');
    const btnLogout = document.getElementById('btn-logout');
    
    let currentBookData = null;
    let currentCoverIndex = 0;

    // Inicia verificando o Token
    chrome.storage.local.get(['violib_token'], function(result) {
        if (result.violib_token) {
            if(statusText) statusText.textContent = "Verificando sessão...";
            showView('save');
            
            // Valida o token com o backend
            chrome.runtime.sendMessage({ action: 'VERIFY_TOKEN', token: result.violib_token }, (res) => {
                if (res && res.valid) {
                    checkPage();
                } else {
                    chrome.storage.local.remove('violib_token');
                    showFeedback('Sessão expirada. Faça login novamente.', 'error');
                    showView('login');
                }
            });
        } else {
            showView('login');
        }
    });

    function showView(view) {
        if(loginView) loginView.classList.add('hidden');
        if(saveView) saveView.classList.add('hidden');
        if (view === 'login' && loginView) loginView.classList.remove('hidden');
        if (view === 'save' && saveView) saveView.classList.remove('hidden');
    }

    function showFeedback(msg, type) {
        if(!feedback) return;
        feedback.textContent = msg;
        feedback.className = '';
        feedback.classList.add(`feedback-${type}`);
        setTimeout(() => feedback.classList.add('hidden'), 5000);
    }

    // ==========================================
    // LOGIN (Escuta o Form nativo para suportar o Enter)
    // ==========================================
    loginForm?.addEventListener('submit', (e) => {
        e.preventDefault(); 
        
        const email = document.getElementById('email')?.value;
        const password = document.getElementById('password')?.value;

        if (!email || !password) return showFeedback('Preencha os campos', 'error');

        if(btnLogin) {
            btnLogin.disabled = true;
            btnLogin.textContent = 'Aguarde...';
        }

        chrome.runtime.sendMessage({ action: 'LOGIN', credentials: { email, password } }, (response) => {
            if(btnLogin) {
                btnLogin.disabled = false;
                btnLogin.textContent = 'Acessar Conta';
            }

            if (response && response.success) {
                showView('save');
                checkPage();
            } else {
                showFeedback(response?.error || 'Erro no login', 'error');
            }
        });
    });

    btnLogout?.addEventListener('click', () => {
        chrome.storage.local.remove('violib_token', () => {
            showView('login');
            const preview = document.getElementById('book-preview');
            if(preview) preview.classList.add('hidden');
        });
    });

    // ==========================================
    // CAPTURA DA PÁGINA (Com Auto-Refresh/Polling)
    // ==========================================
    function checkPage(attempt = 1) {
        const MAX_ATTEMPTS = 10;
        const RETRY_INTERVAL = 1000; // 1 segundo entre tentativas

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs[0];

            if (tab.url && (tab.url.match(/amazon\.(com|com\.br)/) || tab.url.includes('panini.com.br') || tab.url.includes('estantevirtual.com.br'))) {
                if(statusText && attempt === 1) statusText.textContent = "Lendo informações do livro...";
                
                chrome.tabs.sendMessage(tab.id, { action: "EXTRACT_BOOK_DATA" }, (response) => {
                    // Se não encontrou o livro ou houve erro de injeção temporário
                    if (chrome.runtime.lastError || !response || (!response.title && !response.isbn)) {
                        if (attempt < MAX_ATTEMPTS) {
                            if(statusText) statusText.textContent = `Aguardando carregamento da página... (${attempt}/${MAX_ATTEMPTS})`;
                            // Tenta novamente após 1 segundo
                            setTimeout(() => checkPage(attempt + 1), RETRY_INTERVAL);
                        } else {
                            if(statusText) statusText.textContent = "Nenhum livro encontrado. Atualize a página e tente novamente.";
                        }
                        return;
                    }

                    // Livro encontrado com sucesso! Interrompe as tentativas.
                    currentBookData = response;
                    currentCoverIndex = 0;
                    if(statusText) statusText.textContent = "Livro pronto para importação!";
                    
                    const preview = document.getElementById('book-preview');
                    if(preview) preview.classList.remove('hidden');
                    
                    const titleEl = document.getElementById('preview-title');
                    if(titleEl) titleEl.textContent = response.title;
                    
                    const authorEl = document.getElementById('preview-author');
                    if(authorEl) authorEl.textContent = response.authors.join(', ');
                    
                    let badges = [];
                    if (response.isbn) badges.push(`ISBN: ${response.isbn}`);
                    if (response.publisher) badges.push(response.publisher);
                    
                    const badgesEl = document.getElementById('preview-badges');
                    if(badgesEl) badgesEl.textContent = badges.join(' • ');

                    updateCoverDisplay();
                    if(btnSave) btnSave.disabled = false;
                });

            } else {
                if(statusText) statusText.textContent = "Navegue até a página de um livro suportado para salvá-lo.";
            }
        });
    }

    // ==========================================
    // CARROSSEL DE CAPAS
    // ==========================================
    function updateCoverDisplay() {
        const coverEl = document.getElementById('preview-cover');
        const btnPrev = document.getElementById('btn-prev-cover');
        const btnNext = document.getElementById('btn-next-cover');

        if (!coverEl) return;

        if (currentBookData && currentBookData.covers && currentBookData.covers.length > 0) {
            coverEl.src = currentBookData.covers[currentCoverIndex];
            coverEl.style.display = 'block';
            
            if (currentBookData.covers.length > 1) {
                btnPrev?.classList.remove('hidden');
                btnNext?.classList.remove('hidden');
            } else {
                btnPrev?.classList.add('hidden');
                btnNext?.classList.add('hidden');
            }
        } else {
            coverEl.style.display = 'none';
            btnPrev?.classList.add('hidden');
            btnNext?.classList.add('hidden');
        }
    }

    document.getElementById('btn-prev-cover')?.addEventListener('click', () => {
        if (currentCoverIndex > 0) {
            currentCoverIndex--;
            updateCoverDisplay();
        }
    });

    document.getElementById('btn-next-cover')?.addEventListener('click', () => {
        if (currentBookData && currentCoverIndex < currentBookData.covers.length - 1) {
            currentCoverIndex++;
            updateCoverDisplay();
        }
    });

    // ==========================================
    // SUBMISSÃO
    // ==========================================
    btnSave?.addEventListener('click', () => {
        if (!currentBookData) return;

        btnSave.disabled = true;
        btnSave.innerHTML = '<span class="status-dot" style="margin-right:8px; width:6px; height:6px; background:#000;"></span> Salvando...';

        const dataToSend = {
            ...currentBookData,
            selectedCover: currentBookData.covers && currentBookData.covers.length > 0 ? currentBookData.covers[currentCoverIndex] : ''
        };

        chrome.runtime.sendMessage({ action: 'SAVE_BOOK', bookData: dataToSend }, (response) => {
            if (response && response.success) {
                showFeedback('Livro salvo com sucesso!', 'success');
                btnSave.textContent = 'Salvo ✓';
            } else {
                showFeedback(response?.error || 'Erro ao salvar', 'error');
                btnSave.disabled = false;
                btnSave.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg> Salvar na Biblioteca';
            }
        });
    });
});