// Este script é injetado automaticamente em todas as páginas da Amazon.com.br
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "EXTRACT_BOOK_DATA") {
        const bookData = extractAmazonData();
        sendResponse(bookData);
    }
    return true;
});

function extractAmazonData() {
    // 1. Título e Subtítulo
    const titleEl = document.querySelector('#productTitle') || document.querySelector('#title');
    const title = titleEl ? titleEl.innerText.trim() : '';
    
    const subtitleEl = document.querySelector('#productSubtitle');
    const subtitle = subtitleEl ? subtitleEl.innerText.trim() : '';

    // 2. Autores
    const authors = [];
    const authorEls = document.querySelectorAll('.author.notFaded a, #bylineInfo a');
    authorEls.forEach(el => {
        const text = el.innerText.trim();
        // Evita capturar "Pesquisar resultados", comum na Amazon
        if (text && !text.includes('Pesquisar') && !authors.includes(text)) {
            authors.push(text);
        }
    });

    let coverImage = '';
    const imgEl = document.querySelector('#imgBlkFront') || document.querySelector('#ebooksImgBlkFront') || document.querySelector('#landingImage');
    
    if (imgEl) {
        coverImage = imgEl.src;
        if (coverImage.includes('data:image')) {
            const dynamicImagesStr = imgEl.getAttribute('data-a-dynamic-image');
            if (dynamicImagesStr) {
                try {
                    const parsed = JSON.parse(dynamicImagesStr);
                    coverImage = Object.keys(parsed)[0]; // Pega a URL de maior resolução
                } catch (e) { console.warn("Erro ao parsear imagem dinâmica", e); }
            }
        }
    }

    let publisher = '', releaseYear = '', isbn = '', edition = '';

    // Função de limpeza de Unicode invisível
    const cleanText = (txt) => txt.replace(/[\u200e\u200f\u202a-\u202c]/gi, '').replace(/\s+/g, ' ').trim();

    // Primeiro tenta RPI
    const rpiPublisher = document.querySelector('#rpi-attribute-book_details-publisher .rpi-attribute-value');
    if (rpiPublisher) publisher = cleanText(rpiPublisher.innerText);

    const rpiPubDate = document.querySelector('#rpi-attribute-book_details-publication_date .rpi-attribute-value');
    if (rpiPubDate) {
        const dateMatch = cleanText(rpiPubDate.innerText).match(/\b(18|19|20)\d{2}\b/);
        if (dateMatch) releaseYear = dateMatch[0];
    }

    const rpiEdition = document.querySelector('#rpi-attribute-book_details-edition .rpi-attribute-value');
    if (rpiEdition) {
        const edMatch = cleanText(rpiEdition.innerText).match(/(\d+)/);
        if (edMatch) edition = edMatch[1];
    }

    const rpiIsbn = document.querySelector('#rpi-attribute-book_details-isbn13 .rpi-attribute-value') || document.querySelector('#rpi-attribute-book_details-isbn10 .rpi-attribute-value');
    if (rpiIsbn) isbn = cleanText(rpiIsbn.innerText).replace(/\D/g, '');

    if (!publisher || !isbn) {
        const bullets = document.querySelectorAll('#detailBullets_feature_div ul li, #productDetailsTable tr, #detail-bullets table tr');
        bullets.forEach(li => {
            const text = cleanText(li.innerText).toLowerCase();
            const originalText = cleanText(li.innerText);
            
            if (text.includes('editora')) {
                const parts = originalText.split(':');
                if (parts.length > 1) {
                    const pubInfo = parts[1].split(';');
                    if (!publisher) publisher = pubInfo[0].split('(')[0].trim();
                    if (!edition) {
                        const edMatch = originalText.match(/(\d+)[a-zªº]*\s*edição/i);
                        if (edMatch) edition = edMatch[1];
                    }
                    if (!releaseYear) {
                        const dateMatch = originalText.match(/\b(18|19|20)\d{2}\b/);
                        if (dateMatch) releaseYear = dateMatch[0];
                    }
                }
            }
            if (text.includes('isbn-13') || text.includes('isbn-10')) {
                if (!isbn) isbn = originalText.split(':')[1].replace(/\D/g, '').trim();
            }
        });
    }

    return { title, subtitle, authors, coverImage, publisher, releaseYear, isbn, edition };
}