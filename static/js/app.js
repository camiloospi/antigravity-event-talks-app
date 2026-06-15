document.addEventListener('DOMContentLoaded', () => {
    // State Management
    let allReleases = [];
    let activeFilter = 'all';
    let searchQuery = '';
    let activeView = 'grid'; // 'grid' or 'timeline'
    let selectedRelease = null;

    // DOM Elements
    const releasesContainer = document.getElementById('releases-container');
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = document.getElementById('refresh-icon');
    const lastUpdatedText = document.getElementById('last-updated-text');
    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    const btnResetFilters = document.getElementById('btn-reset-filters');
    const filterTypesContainer = document.getElementById('filter-types');
    
    // View Switchers
    const viewGrid = document.getElementById('view-grid');
    const viewTimeline = document.getElementById('view-timeline');

    // Stats Counters
    const statTotal = document.querySelector('#stat-total .stat-value');
    const statFeatures = document.querySelector('#stat-features .stat-value');
    const statFixes = document.querySelector('#stat-fixes .stat-value');
    const statDeprecations = document.querySelector('#stat-deprecations .stat-value');

    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnCancelTweet = document.getElementById('btn-cancel-tweet');
    const btnPostTweet = document.getElementById('btn-post-tweet');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCount = document.getElementById('char-count');
    const progressCircle = document.getElementById('progress-circle');
    const previewTypeBadge = document.getElementById('preview-type-badge');
    const previewDateText = document.getElementById('preview-date-text');
    const previewOriginalText = document.getElementById('preview-original-text');

    // SVG Progress Circle configuration
    const circleRadius = 11;
    const circleCircumference = 2 * Math.PI * circleRadius;
    progressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;

    // Initialization
    function init() {
        setupEventListeners();
        fetchReleases(false);
    }

    // Event Listeners setup
    function setupEventListeners() {
        // Refresh button
        btnRefresh.addEventListener('click', () => fetchReleases(true));

        // Search Input
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase().trim();
            if (searchQuery.length > 0) {
                searchClear.style.display = 'block';
            } else {
                searchClear.style.display = 'none';
            }
            renderReleases();
        });

        // Search Clear
        searchClear.addEventListener('click', () => {
            searchInput.value = '';
            searchQuery = '';
            searchClear.style.display = 'none';
            renderReleases();
        });

        // Reset Filters Button (from empty state)
        btnResetFilters.addEventListener('click', () => {
            searchInput.value = '';
            searchQuery = '';
            searchClear.style.display = 'none';
            activeFilter = 'all';
            updateActiveFilterButton();
            renderReleases();
        });

        // View Toggles
        viewGrid.addEventListener('click', () => {
            setView('grid');
        });
        viewTimeline.addEventListener('click', () => {
            setView('timeline');
        });

        // Modal close operations
        btnCloseModal.addEventListener('click', closeComposer);
        btnCancelTweet.addEventListener('click', closeComposer);
        tweetModal.addEventListener('click', (e) => {
            if (e.target === tweetModal) closeComposer();
        });

        // Live Twitter character count
        tweetTextarea.addEventListener('input', updateTweetProgress);

        // Share/Tweet execution
        btnPostTweet.addEventListener('click', postTweet);
    }

    // Fetch Release Notes from Flask Backend API
    function fetchReleases(forceRefresh = false) {
        // Set UI Loading State
        loadingState.style.display = 'block';
        releasesContainer.style.display = 'none';
        emptyState.style.display = 'none';
        btnRefresh.disabled = true;
        refreshIcon.classList.add('spinning');

        let url = '/api/releases';
        if (forceRefresh) {
            url += '?refresh=true';
        }

        fetch(url)
            .then(response => {
                if (!response.ok) throw new Error('Error de red al obtener las notas');
                return response.json();
            })
            .then(data => {
                if (data.success) {
                    allReleases = data.releases;
                    lastUpdatedText.textContent = `Actualizado: ${data.last_updated} ${data.cached ? '(Caché)' : '(Reciente)'}`;
                    
                    // Populate stats, filters, and cards
                    updateStats();
                    renderFilters();
                    renderReleases();
                } else {
                    console.error('API Error:', data.error);
                    alert('Error al obtener datos del servidor: ' + data.error);
                }
            })
            .catch(error => {
                console.error('Error fetching release notes:', error);
                alert('No se pudo conectar con el servidor para obtener las notas.');
            })
            .finally(() => {
                loadingState.style.display = 'none';
                releasesContainer.style.display = activeView === 'grid' ? 'grid' : 'flex';
                btnRefresh.disabled = false;
                refreshIcon.classList.remove('spinning');
            });
    }

    // Calculate and render stats dynamically
    function updateStats() {
        const total = allReleases.length;
        const features = allReleases.filter(r => r.type.toLowerCase().includes('feature') || r.type.toLowerCase().includes('característica')).length;
        const fixes = allReleases.filter(r => r.type.toLowerCase().includes('fix') || r.type.toLowerCase().includes('corrección')).length;
        
        // Count deprecations, notes or deprecations
        const deprecations = allReleases.filter(r => {
            const type = r.type.toLowerCase();
            return type.includes('deprec') || type.includes('note') || type.includes('nota');
        }).length;

        animateCount(statTotal, total);
        animateCount(statFeatures, features);
        animateCount(statFixes, fixes);
        animateCount(statDeprecations, deprecations);
    }

    // Smooth counter animation
    function animateCount(element, target) {
        let current = parseInt(element.textContent) || 0;
        if (current === target) return;
        
        const duration = 800; // ms
        const stepTime = Math.max(Math.floor(duration / Math.abs(target - current)), 15);
        
        const timer = setInterval(() => {
            if (current < target) {
                current++;
            } else if (current > target) {
                current--;
            }
            element.textContent = current;
            if (current === target) {
                clearInterval(timer);
            }
        }, stepTime);
    }

    // Build the dynamic filter tags
    function renderFilters() {
        // Find unique types
        const types = new Set();
        allReleases.forEach(r => {
            if (r.type) types.add(r.type);
        });

        // Clear existing filter buttons except 'All'
        const allButton = filterTypesContainer.querySelector('button[data-type="all"]');
        filterTypesContainer.innerHTML = '';
        filterTypesContainer.appendChild(allButton);

        // Add dynamically discovered filters
        Array.from(types).sort().forEach(type => {
            const btn = document.createElement('button');
            btn.className = 'btn-filter';
            btn.setAttribute('data-type', type);
            btn.textContent = type;
            
            btn.addEventListener('click', () => {
                activeFilter = type;
                updateActiveFilterButton();
                renderReleases();
            });

            filterTypesContainer.appendChild(btn);
        });

        // Set up event for All button again
        allButton.addEventListener('click', () => {
            activeFilter = 'all';
            updateActiveFilterButton();
            renderReleases();
        });
    }

    function updateActiveFilterButton() {
        const buttons = filterTypesContainer.querySelectorAll('.btn-filter');
        buttons.forEach(btn => {
            if (btn.getAttribute('data-type') === activeFilter) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }

    // Change layout view (grid/timeline)
    function setView(view) {
        if (view === activeView) return;
        activeView = view;

        if (view === 'grid') {
            viewGrid.classList.add('active');
            viewTimeline.classList.remove('active');
            releasesContainer.className = 'releases-grid';
        } else {
            viewGrid.classList.remove('active');
            viewTimeline.classList.add('active');
            releasesContainer.className = 'releases-timeline';
        }
    }

    // Render Cards in Container
    function renderReleases() {
        releasesContainer.innerHTML = '';

        // Filter releases
        const filtered = allReleases.filter(r => {
            const matchesCategory = (activeFilter === 'all' || r.type === activeFilter);
            const matchesSearch = !searchQuery || 
                r.type.toLowerCase().includes(searchQuery) ||
                r.date.toLowerCase().includes(searchQuery) ||
                r.text.toLowerCase().includes(searchQuery);
            return matchesCategory && matchesSearch;
        });

        if (filtered.length === 0) {
            emptyState.style.display = 'flex';
            releasesContainer.style.display = 'none';
            return;
        }

        emptyState.style.display = 'none';
        releasesContainer.style.display = activeView === 'grid' ? 'grid' : 'flex';

        // Render each release card
        filtered.forEach(release => {
            const card = document.createElement('article');
            card.className = 'release-card';
            card.setAttribute('id', `card-${release.id}`);
            
            // Set category CSS variables dynamically
            const categoryColors = getCategoryColors(release.type);
            card.style.setProperty('--type-color', categoryColors.color);
            card.style.setProperty('--type-bg', categoryColors.bg);

            card.innerHTML = `
                <div class="release-card-header">
                    <span class="category-tag">${release.type}</span>
                    <span class="release-date">${release.date}</span>
                </div>
                <div class="release-card-body">
                    ${release.html}
                </div>
                <div class="release-card-footer">
                    <a href="${release.link}" target="_blank" class="btn-card-action" rel="noopener noreferrer">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i> Fuente
                    </a>
                    <button class="btn-card-action btn-card-tweet" data-id="${release.id}" title="Compartir en Twitter/X">
                        <i class="fa-brands fa-x-twitter"></i> Compartir
                    </button>
                </div>
            `;

            // Bind Tweet Button click
            const tweetBtn = card.querySelector('.btn-card-tweet');
            tweetBtn.addEventListener('click', () => openTweetModal(release));

            releasesContainer.appendChild(card);
        });
    }

    // Helper to resolve custom colors per category/type
    function getCategoryColors(type) {
        const typeLower = type.toLowerCase();
        if (typeLower.includes('feature') || typeLower.includes('característica')) {
            return { color: 'var(--color-feature)', bg: 'var(--color-feature-bg)' };
        }
        if (typeLower.includes('fix') || typeLower.includes('corrección')) {
            return { color: 'var(--color-fix)', bg: 'var(--color-fix-bg)' };
        }
        if (typeLower.includes('deprec') || typeLower.includes('obsoleto')) {
            return { color: 'var(--color-deprecation)', bg: 'var(--color-deprecation-bg)' };
        }
        if (typeLower.includes('change') || typeLower.includes('cambio') || typeLower.includes('modific')) {
            return { color: 'var(--color-changed)', bg: 'var(--color-changed-bg)' };
        }
        return { color: 'var(--color-default)', bg: 'var(--color-default-bg)' };
    }

    // Modal Operations
    function openTweetModal(release) {
        selectedRelease = release;

        // Formulate a beautiful default tweet content
        // Must fit within X character limits. Let's make a crisp summary.
        const headerText = `[BigQuery ${release.type}] (${release.date})\n\n`;
        const footerText = `\n\nDetalles: ${release.link} #BigQuery #GoogleCloud`;
        
        // Trim content to fit the rest of the 280 character limit
        const allowedLength = 280 - headerText.length - footerText.length;
        
        // Clean up text double line breaks, trim whitespaces
        let cleanText = release.text.replace(/\s+/g, ' ');
        if (cleanText.length > allowedLength) {
            cleanText = cleanText.substring(0, allowedLength - 3) + '...';
        }
        
        const defaultTweet = `${headerText}${cleanText}${footerText}`;

        // Load preview details in Modal
        previewTypeBadge.textContent = release.type;
        const colors = getCategoryColors(release.type);
        previewTypeBadge.style.color = colors.color;
        previewTypeBadge.style.backgroundColor = colors.bg;
        
        previewDateText.textContent = release.date;
        previewOriginalText.innerHTML = release.html;
        
        // Set composer value
        tweetTextarea.value = defaultTweet;
        
        // Open modal
        tweetModal.classList.add('active');
        tweetModal.setAttribute('aria-hidden', 'false');
        
        // Trigger initial count calculations
        updateTweetProgress();
        
        // Focus textarea
        setTimeout(() => tweetTextarea.focus(), 100);
    }

    function closeComposer() {
        tweetModal.classList.remove('active');
        tweetModal.setAttribute('aria-hidden', 'true');
        selectedRelease = null;
    }

    function updateTweetProgress() {
        const text = tweetTextarea.value;
        const currentLength = text.length;
        const maxLength = 280;
        const remaining = maxLength - currentLength;
        
        // Update number count
        charCount.textContent = remaining;

        // Update SVG Progress ring
        const percentage = Math.min((currentLength / maxLength) * 100, 100);
        const offset = circleCircumference - (percentage / 100) * circleCircumference;
        progressCircle.style.strokeDashoffset = offset;

        // Change colors if limit is close
        if (remaining <= 0) {
            progressCircle.style.stroke = '#ff2424'; // Red
            charCount.style.color = '#ff2424';
            btnPostTweet.disabled = true;
        } else if (remaining <= 20) {
            progressCircle.style.stroke = '#ffd166'; // Amber/Yellow
            charCount.style.color = '#ffd166';
            btnPostTweet.disabled = false;
        } else {
            progressCircle.style.stroke = 'var(--color-feature)'; // Cyan
            charCount.style.color = 'var(--color-text-secondary)';
            btnPostTweet.disabled = false;
        }
    }

    function postTweet() {
        if (!tweetTextarea.value.trim()) return;
        
        const tweetText = encodeURIComponent(tweetTextarea.value);
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${tweetText}`;
        
        // Open intent in new tab
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
        closeComposer();
    }

    // Run Initial logic
    init();
});
