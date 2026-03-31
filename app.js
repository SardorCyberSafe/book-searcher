(function() {
    'use strict';

    let currentLang = localStorage.getItem('bs_lang') || 'uz';
    let favorites = JSON.parse(localStorage.getItem('bs_favorites') || '[]');
    let readingList = JSON.parse(localStorage.getItem('bs_reading') || '[]');
    let currentPage = 1;
    let currentQuery = '';
    let totalResults = 0;
    let debounceTimer = null;

    function t(key) {
        return translations[currentLang][key] || key;
    }

    function init() {
        setupEventListeners();
        applyLanguage();
        renderSavedLists();
    }

    function setupEventListeners() {
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentLang = btn.dataset.lang;
                localStorage.setItem('bs_lang', currentLang);
                applyLanguage();
                renderSavedLists();
            });
        });

        document.getElementById('searchBtn').addEventListener('click', () => {
            currentPage = 1;
            searchBooks();
        });

        document.getElementById('searchInput').addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                currentPage = 1;
                searchBooks();
            }
        });

        document.getElementById('searchInput').addEventListener('input', () => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                const val = document.getElementById('searchInput').value.trim();
                if (val.length >= 3) {
                    currentPage = 1;
                    searchBooks();
                }
            }, 600);
        });

        document.getElementById('filterLang').addEventListener('change', () => { currentPage = 1; searchBooks(); });
        document.getElementById('filterSort').addEventListener('change', () => { currentPage = 1; searchBooks(); });
        document.getElementById('yearFrom').addEventListener('change', () => { currentPage = 1; searchBooks(); });
        document.getElementById('yearTo').addEventListener('change', () => { currentPage = 1; searchBooks(); });

        document.querySelectorAll('.tab-btn').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                const tabName = tab.dataset.tab;
                document.getElementById('favoritesList').style.display = tabName === 'favorites' ? 'block' : 'none';
                document.getElementById('readingList').style.display = tabName === 'reading' ? 'block' : 'none';
            });
        });

        document.getElementById('modalClose').addEventListener('click', closeModal);
        document.getElementById('modalOverlay').addEventListener('click', e => {
            if (e.target === e.currentTarget) closeModal();
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') closeModal();
        });
    }

    function applyLanguage() {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            el.textContent = t(key);
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            el.placeholder = t(key);
        });
    }

    async function searchBooks() {
        const query = document.getElementById('searchInput').value.trim();
        if (!query) return;

        currentQuery = query;
        const lang = document.getElementById('filterLang').value;
        const sort = document.getElementById('filterSort').value;
        const yearFrom = document.getElementById('yearFrom').value;
        const yearTo = document.getElementById('yearTo').value;

        let url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=20&offset=${(currentPage - 1) * 20}`;

        if (lang) url += `&language=${lang}`;
        if (sort === 'new') url += '&sort=new';
        else if (sort === 'old') url += '&sort=old';
        else if (sort === 'title') url += '&sort=title';
        else url += '&sort=relevance';

        if (yearFrom) url += `&first_publish_year=[${yearFrom}+TO+*]`;
        if (yearTo) url += `&first_publish_year=[*+TO+${yearTo}]`;

        showLoading(true);
        showEmpty(false);

        try {
            const resp = await fetch(url);
            const data = await resp.json();

            totalResults = data.numFound || 0;
            renderResults(data.docs || []);
            renderPagination();
        } catch (err) {
            console.error('Search error:', err);
            document.getElementById('bookGrid').innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <div class="empty-icon">⚠️</div>
                    <p>Xatolik yuz berdi. Qayta urinib ko'ring.</p>
                </div>
            `;
        }

        showLoading(false);
    }

    function renderResults(books) {
        const grid = document.getElementById('bookGrid');
        const countEl = document.getElementById('resultsCount');

        countEl.textContent = `${totalResults.toLocaleString()} ${t('resultsTitle').toLowerCase()}`;

        if (!books.length) {
            grid.innerHTML = `
                <div class="empty-state" style="grid-column:1/-1">
                    <div class="empty-icon">📭</div>
                    <p><strong>${t('noResults')}</strong></p>
                    <p>${t('noResultsDesc')}</p>
                </div>
            `;
            return;
        }

        grid.innerHTML = books.map(book => {
            const title = book.title || t('unknown');
            const author = book.author_name ? book.author_name.slice(0, 2).join(', ') : t('unknown');
            const year = book.first_publish_year || '';
            const coverId = book.cover_i;
            const key = book.key || '';
            const isFav = favorites.some(f => f.key === key);
            const isReading = readingList.some(r => r.key === key);

            const coverHtml = coverId
                ? `<img class="book-cover" src="https://covers.openlibrary.org/b/id/${coverId}-M.jpg" alt="${title}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                   <div class="book-cover-placeholder" style="display:none">${t('noCover')}</div>`
                : `<div class="book-cover-placeholder">${t('noCover')}</div>`;

            return `
                <div class="book-card" onclick="window.openBook('${key}')">
                    ${coverHtml}
                    <div class="book-info">
                        <div class="book-title">${escapeHtml(title)}</div>
                        <div class="book-author">${escapeHtml(author)}</div>
                        ${year ? `<div class="book-year">📅 ${year}</div>` : ''}
                    </div>
                    <div class="book-actions" onclick="event.stopPropagation()">
                        <button class="${isFav ? 'saved' : ''}" onclick="window.toggleFavorite('${key}', this)" title="${t('favorites')}">❤️</button>
                        <button class="${isReading ? 'saved' : ''}" onclick="window.toggleReading('${key}', this)" title="${t('readingList')}">📋</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderPagination() {
        const container = document.getElementById('pagination');
        const totalPages = Math.min(Math.ceil(totalResults / 20), 50);

        if (totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let html = '';
        if (currentPage > 1) {
            html += `<button class="page-btn" onclick="window.goToPage(${currentPage - 1})">←</button>`;
        }

        const start = Math.max(1, currentPage - 2);
        const end = Math.min(totalPages, currentPage + 2);

        for (let i = start; i <= end; i++) {
            html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="window.goToPage(${i})">${i}</button>`;
        }

        if (currentPage < totalPages) {
            html += `<button class="page-btn" onclick="window.goToPage(${currentPage + 1})">→</button>`;
        }

        container.innerHTML = html;
    }

    window.goToPage = function(page) {
        currentPage = page;
        searchBooks();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.openBook = async function(key) {
        if (!key) return;

        try {
            const resp = await fetch(`https://openlibrary.org${key}.json`);
            const book = await resp.json();
            showBookModal(book);
        } catch (err) {
            console.error('Error fetching book details:', err);
        }
    };

    function showBookModal(book) {
        const body = document.getElementById('modalBody');
        const title = book.title || t('unknown');
        const authors = book.authors ? book.authors.map(a => a.name).join(', ') : t('unknown');
        const year = book.first_publish_date || '';
        const pages = book.number_of_pages || '';
        const langNames = book.translations ? book.translations.map(l => l.key).join(', ') : '';
        const publishers = book.publishers ? book.publishers.map(p => p.name || p).join(', ') : '';
        const subjects = book.subjects ? book.subjects.slice(0, 8) : [];
        const coverId = book.covers && book.covers.length ? book.covers[0] : null;
        const key = book.key || '';

        const coverUrl = coverId
            ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
            : '';

        const olUrl = `https://openlibrary.org${key}`;
        const borrowUrl = `https://openlibrary.org${key}/borrow`;

        body.innerHTML = `
            ${coverUrl ? `<img class="modal-cover" src="${coverUrl}" alt="${escapeHtml(title)}" onerror="this.style.display='none'">` : ''}
            <div>
                <h2 class="modal-title">${escapeHtml(title)}</h2>
                <p class="modal-author">${t('author')}: ${escapeHtml(authors)}</p>
                <div class="modal-meta">
                    ${year ? `<span class="meta-tag">📅 ${year}</span>` : ''}
                    ${pages ? `<span class="meta-tag">📄 ${pages} ${t('pages')}</span>` : ''}
                    ${langNames ? `<span class="meta-tag">🌐 ${escapeHtml(langNames)}</span>` : ''}
                </div>
                ${book.description ? `<p class="modal-desc">${typeof book.description === 'string' ? escapeHtml(book.description) : escapeHtml(book.description.value || '')}</p>` : ''}
                ${subjects.length ? `
                    <div style="margin-bottom:14px">
                        <strong style="font-size:0.85rem">${t('subjects')}:</strong>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
                            ${subjects.map(s => `<span class="meta-tag">${escapeHtml(s)}</span>`).join('')}
                        </div>
                    </div>
                ` : ''}
                ${publishers ? `<p style="font-size:0.85rem;color:var(--text-light);margin-bottom:10px">${t('publisher')}: ${escapeHtml(publishers)}</p>` : ''}
                <div class="modal-links">
                    <a href="${olUrl}" target="_blank">Open Library</a>
                    <a href="${borrowUrl}" target="_blank">${t('readOnline')}</a>
                </div>
            </div>
        `;

        document.getElementById('modalOverlay').classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        document.getElementById('modalOverlay').classList.remove('active');
        document.body.style.overflow = '';
    }

    window.toggleFavorite = function(key, btn) {
        const idx = favorites.findIndex(f => f.key === key);
        if (idx > -1) {
            favorites.splice(idx, 1);
            btn.classList.remove('saved');
        } else {
            const card = btn.closest('.book-card');
            const title = card.querySelector('.book-title').textContent;
            const author = card.querySelector('.book-author').textContent;
            const cover = card.querySelector('.book-cover');
            favorites.push({
                key,
                title,
                author,
                cover: cover ? cover.src : ''
            });
            btn.classList.add('saved');
        }
        localStorage.setItem('bs_favorites', JSON.stringify(favorites));
        renderSavedLists();
    };

    window.toggleReading = function(key, btn) {
        const idx = readingList.findIndex(r => r.key === key);
        if (idx > -1) {
            readingList.splice(idx, 1);
            btn.classList.remove('saved');
        } else {
            const card = btn.closest('.book-card');
            const title = card.querySelector('.book-title').textContent;
            const author = card.querySelector('.book-author').textContent;
            const cover = card.querySelector('.book-cover');
            readingList.push({
                key,
                title,
                author,
                cover: cover ? cover.src : ''
            });
            btn.classList.add('saved');
        }
        localStorage.setItem('bs_reading', JSON.stringify(readingList));
        renderSavedLists();
    };

    function renderSavedLists() {
        const favList = document.getElementById('favoritesList');
        const readList = document.getElementById('readingList');

        if (!favorites.length) {
            favList.innerHTML = `<p style="text-align:center;padding:20px;color:var(--text-lighter);font-size:0.85rem">${t('noFav')}</p>`;
        } else {
            favList.innerHTML = favorites.map(item => `
                <div class="saved-item" onclick="window.openBook('${item.key}')">
                    <img class="saved-item-cover" src="${item.cover}" alt="" onerror="this.style.display='none'">
                    <div class="saved-item-info">
                        <div class="saved-item-title">${escapeHtml(item.title)}</div>
                        <div class="saved-item-author">${escapeHtml(item.author)}</div>
                    </div>
                    <button class="saved-item-remove" onclick="event.stopPropagation();window.removeFavorite('${item.key}')">×</button>
                </div>
            `).join('');
        }

        if (!readingList.length) {
            readList.innerHTML = `<p style="text-align:center;padding:20px;color:var(--text-lighter);font-size:0.85rem">${t('noReading')}</p>`;
        } else {
            readList.innerHTML = readingList.map(item => `
                <div class="saved-item" onclick="window.openBook('${item.key}')">
                    <img class="saved-item-cover" src="${item.cover}" alt="" onerror="this.style.display='none'">
                    <div class="saved-item-info">
                        <div class="saved-item-title">${escapeHtml(item.title)}</div>
                        <div class="saved-item-author">${escapeHtml(item.author)}</div>
                    </div>
                    <button class="saved-item-remove" onclick="event.stopPropagation();window.removeReading('${item.key}')">×</button>
                </div>
            `).join('');
        }
    }

    window.removeFavorite = function(key) {
        favorites = favorites.filter(f => f.key !== key);
        localStorage.setItem('bs_favorites', JSON.stringify(favorites));
        renderSavedLists();
        renderResults(document.querySelectorAll('.book-card').length ? [] : []);
    };

    window.removeReading = function(key) {
        readingList = readingList.filter(r => r.key !== key);
        localStorage.setItem('bs_reading', JSON.stringify(readingList));
        renderSavedLists();
    };

    function showLoading(show) {
        document.getElementById('loading').style.display = show ? 'block' : 'none';
    }

    function showEmpty(show) {
        document.getElementById('emptyState').style.display = show ? 'block' : 'none';
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
