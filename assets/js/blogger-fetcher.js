const BLOG_ID = "mahadevastrologerma";
let startIndex = 1;
const maxResults = 8;

function getBloggerSlug(post) {
    const alternate = post.link?.find(link => link.rel === "alternate");
    if (!alternate?.href) return null;

    try {
        const url = new URL(alternate.href);
        const rawSlug = url.pathname.split("/").pop().replace(/\.html$/i, "");
        return decodeURIComponent(rawSlug);
    } catch (error) {
        console.warn("Invalid Blogger permalink:", alternate.href, error);
        return null;
    }
}

function loadRoyalArticles() {
    const grid = document.getElementById('blogger-posts');
    if (!grid) return;

    const script = document.createElement('script');
    script.src = `https://${BLOG_ID}.blogspot.com/feeds/posts/default?alt=json-in-script&callback=renderBloggerPosts&max-results=${maxResults}&start-index=${startIndex}`;
    script.onerror = () => {
        console.error("Unable to load Blogger articles.");
    };
    document.body.appendChild(script);
}

window.renderBloggerPosts = function(data) {
    const grid = document.getElementById('blogger-posts');
    const entries = data?.feed?.entry || [];

    if (!entries.length) {
        updateLoadMoreButton(0);
        return;
    }

    let htmlContent = '';

    entries.forEach((post, index) => {
        const title = post.title?.$t || "Untitled Article";
        const slug = getBloggerSlug(post);

        if (!slug) {
            console.warn("Article skipped: Blogger permalink missing.", title);
            return;
        }

        const internalLink = `/latest-guide/article/${encodeURIComponent(slug)}`;

        const imgUrl = post.media$thumbnail
            ? post.media$thumbnail.url.replace('s72-c', 's1600')
            : '';

        const contentBody = post.content?.$t || post.summary?.$t || "";

        const cleanText = contentBody.replace(/<[^>]*>?/gm, '');
        const summary = cleanText.length > 100
            ? cleanText.substring(0, 100).trim() + '...'
            : cleanText;

        htmlContent += `
            <article class="article-card" style="animation: fadeInUp 0.6s ease forwards; animation-delay: ${index * 0.1}s; opacity:0;">
                ${imgUrl ? `<img src="${imgUrl}" alt="${title}">` : ''}
                <div>
                    <h3>${title}</h3>
                    <p>${summary}</p>
                </div>
                <a href="${internalLink}" class="read-btn" data-key="btn_read_more">READ ARTICLE 🔱</a>
            </article>`;
    });

    if (startIndex === 1) {
        grid.innerHTML = htmlContent;
    } else {
        grid.insertAdjacentHTML('beforeend', htmlContent);
    }

    updateLoadMoreButton(entries.length);

    if (window.updateContent) {
        window.updateContent(localStorage.getItem('selectedLanguage') || 'hi');
    }
};

function updateLoadMoreButton(lastResultCount) {
    let btnContainer = document.getElementById('btn-container');

    if (!btnContainer) {
        btnContainer = document.createElement('div');
        btnContainer.id = 'btn-container';
        btnContainer.style.cssText = "text-align:center; padding: 50px 0; grid-column: 1/-1;";
        document.getElementById('blogger-posts').after(btnContainer);
    }

    if (lastResultCount < maxResults) {
        btnContainer.innerHTML = `<p style="color:var(--gold); font-family:'Cinzel'; opacity:0.6;">— All Wisdom Revealed —</p>`;
    } else {
        btnContainer.innerHTML = `<button id="load-more-btn" onclick="fetchNextBatch()" class="premium-load-btn" data-key="btn_view_more">VIEW MORE GUIDES 🔱</button>`;
    }
}

function fetchNextBatch() {
    startIndex += maxResults;
    loadRoyalArticles();
}

document.addEventListener('DOMContentLoaded', loadRoyalArticles);
