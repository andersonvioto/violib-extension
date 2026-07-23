// Este script é injetado automaticamente em todas as páginas da Amazon/Panini/Estante Virtual
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "EXTRACT_BOOK_DATA") {
        const host = window.location.hostname;
        if (host.includes('amazon.')) sendResponse(extractAmazonData());
        else if (host.includes('panini.')) sendResponse(extractPaniniData());
        else if (host.includes('estantevirtual.')) sendResponse(extractEstanteVirtualData());
    }
    return true;
});

const cleanText = (t) => t ? t.replace(/[\u200e\u200f\u202a-\u202c]/gi, '').replace(/\s+/g, ' ').trim() : '';

function extractAmazonData() {
    const title = cleanText(document.querySelector('#productTitle')?.innerText);
    const subtitle = cleanText(document.querySelector('#productSubtitle')?.innerText);
    const authors = Array.from(document.querySelectorAll('.author.notFaded a, #bylineInfo a')).map(a => cleanText(a.innerText)).filter(t => t && !t.includes('Pesquisar'));
    
    let covers = [];
    
    const mainSelectors = ['#imgBlkFront', '#landingImage', '#ebooksImgBlkFront'];
    for (const selector of mainSelectors) {
        const imgEl = document.querySelector(selector);
        if (imgEl) {
            const dynamic = imgEl.getAttribute('data-a-dynamic-image');
            if (dynamic) {
                try {
                    const parsed = JSON.parse(dynamic);
                    covers.push(...Object.keys(parsed));
                } catch (e) {}
            } else if (imgEl.src) {
                covers.push(imgEl.src);
            }
        }
    }

    const galleryImgs = document.querySelectorAll('img[alt="Product Image"], img[alt="Imagem do produto"], #altImages img');
    galleryImgs.forEach(img => {
        if (img.src && img.src.includes('images/I/')) {
            const highResUrl = img.src.replace(/\._[a-zA-Z0-9_,]+_\./, '.');
            covers.push(highResUrl);
        }
    });

    covers = [...new Set(covers)].filter(url => url && !url.startsWith('data:'));

    let isbn10 = '', isbn13 = '';
    document.querySelectorAll('#detailBullets_feature_div li, #productDetailsTable tr').forEach(el => {
        const txt = cleanText(el.innerText).toLowerCase();
        if (txt.includes('isbn-13')) isbn13 = cleanText(el.innerText).split(':')[1].replace(/\D/g, '');
        if (txt.includes('isbn-10')) isbn10 = cleanText(el.innerText).split(':')[1].replace(/\D/g, '');
    });

    return { title, subtitle, authors, covers, isbn: isbn13 || isbn10, publisher: '', releaseYear: '' };
}

function extractPaniniData() {
    const title = cleanText(document.querySelector('.page-title .base')?.innerText);
    
    let covers = [];
    let authors = [];
    let releaseYear = '';
    let isbn = '';

    const mainImg = document.querySelector('.gallery-placeholder__image, [data-gallery-role="gallery-placeholder-image"]');
    if (mainImg && mainImg.src) covers.push(mainImg.src);
    
    document.querySelectorAll('.fot-img').forEach(i => i.src && covers.push(i.src));
    
    covers = [...new Set(covers)].filter(Boolean);

    const tableRows = document.querySelectorAll('#product-attribute-specs-table tbody tr');
    tableRows.forEach(row => {
        const td = row.querySelector('td.data[data-th]');
        if (!td) return;
        
        const label = td.getAttribute('data-th').toLowerCase();
        const value = cleanText(td.innerText);

        if (label.includes('autor')) {
            authors = value.split(',').map(a => cleanText(a)).filter(Boolean);
        } else if (label.includes('ano')) {
            releaseYear = value;
        } else if (label.includes('isbn')) {
            isbn = value.replace(/\D/g, ''); 
        }
    });

    return { title, subtitle: '', authors, covers, publisher: 'Panini', isbn, releaseYear };
}

function extractEstanteVirtualData() {
    const title = cleanText(document.querySelector('.product-details__header--title')?.innerText || document.querySelector('h1.product-title')?.innerText);
    
    let covers = [];
    document.querySelectorAll('.book-cover-main img, .pictures__carousel__item img').forEach(img => {
        if (img.src) covers.push(img.src);
    });
    covers = [...new Set(covers)].filter(Boolean);

    let authors = [];
    const authorEl = document.querySelector('.product-details__header--author');
    if (authorEl) {
        // Divide os autores por vírgula ou por ' e ', removendo a expressão 'outros'
        authors = cleanText(authorEl.innerText)
            .split(/,| e /i)
            .map(a => cleanText(a))
            .filter(a => a && a.toLowerCase() !== 'outros');
    }

    let publisher = '';
    let releaseYear = '';
    let isbn = '';

    const attributes = document.querySelectorAll('.book-attributes__item');
    attributes.forEach(attr => {
        if (attr.classList.contains('book-attributes__item--publisher')) {
            const pubLink = attr.querySelector('a');
            publisher = pubLink ? cleanText(pubLink.innerText) : cleanText(attr.innerText.replace(/editora:/i, ''));
        } else if (attr.classList.contains('book-attributes__item--year')) {
            releaseYear = cleanText(attr.innerText).replace(/\D/g, '');
        } else if (attr.classList.contains('book-attributes__item--isbn')) {
            isbn = cleanText(attr.innerText).replace(/\D/g, '');
        }
    });

    return { title, subtitle: '', authors, covers, publisher, isbn, releaseYear };
}