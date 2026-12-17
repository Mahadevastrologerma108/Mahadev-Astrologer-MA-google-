/**
 * Mahadev Astrologer MA - Single Article Viewer
 * Supports clean permalink URLs and legacy numeric-ID URLs.
 */

const BLOG_NAME = "mahadevastrologerma";
const SITE_URL = "https://www.mahadevastrologerma.in";

function showArticleError(message) {
    const titleEl = document.getElementById("article-title");
    const contentEl = document.getElementById("article-content");

    if (titleEl) titleEl.textContent = "Post Not Found 🚩";
    if (contentEl) {
        contentEl.textContent = message;
    }
}

function getSlugFromPermalink(entry) {
    const alternate = entry?.link?.find(link => link.rel === "alternate");
    if (!alternate?.href) return null;

    try {
        const url = new URL(alternate.href);
        return decodeURIComponent(
            url.pathname.split("/").pop().replace(/\.html$/i, "")
        );
    } catch (error) {
        console.warn("Could not read Blogger permalink:", error);
        return null;
    }
}

function getRequestedSlug() {
    const params = new URLSearchParams(window.location.search);

    // Clean URL: /latest-guide/article/<slug>
    const segments = window.location.pathname.split("/").filter(Boolean);
    const articleIndex = segments.indexOf("article");

    if (articleIndex !== -1 && segments[articleIndex + 1]) {
        try {
            return decodeURIComponent(segments[articleIndex + 1]);
        } catch (error) {
            return segments[articleIndex + 1];
        }
    }

    // Local testing and older query-based links
    return params.get("slug") || params.get("title") || null;
}

function loadFullPostById(postId) {
    if (!/^\d+$/.test(postId)) {
        showArticleError("The article link is invalid.");
        return;
    }

    const script = document.createElement("script");
    script.src = `https://${BLOG_NAME}.blogspot.com/feeds/posts/default/${encodeURIComponent(postId)}?alt=json-in-script&callback=renderFullPost`;
    script.onerror = () => {
        showArticleError("Unable to load this article from Blogger. Please try again later.");
    };

    document.body.appendChild(script);
}

function findPostBySlug(slug) {
    const script = document.createElement("script");

    script.src = `https://${BLOG_NAME}.blogspot.com/feeds/posts/default?alt=json-in-script&max-results=500&callback=resolveArticleSlug`;

    script.onerror = () => {
        showArticleError("Unable to connect to Blogger. Please try again later.");
    };

    document.body.appendChild(script);
}

window.resolveArticleSlug = function(data) {
    const requestedSlug = getRequestedSlug();
    const entries = data?.feed?.entry || [];

    const matchedPost = entries.find(post => {
        const actualSlug = getSlugFromPermalink(post);
        return actualSlug === requestedSlug;
    });

    if (!matchedPost) {
        showArticleError("The requested article could not be found. Please check the article link.");
        return;
    }

    const postId = matchedPost.id?.$t?.match(/post-(\d+)$/)?.[1];

    if (!postId) {
        showArticleError("The Blogger article ID could not be identified.");
        return;
    }

    loadFullPostById(postId);
};

window.renderFullPost = function(data) {
    const entry = data?.entry;

    if (!entry) {
        showArticleError("The requested article could not be found.");
        return;
    }

    const title = entry.title?.$t || "Mahadev Astrologer MA";
    const content = entry.content?.$t || "";
    const slug = getSlugFromPermalink(entry);

    const titleEl = document.getElementById("article-title");
    const contentEl = document.getElementById("article-content");
    const dynamicTitle = document.getElementById("dynamic-title");
    const dynamicDesc = document.getElementById("dynamic-desc");
    const canonicalLink = document.getElementById("canonical-link");
    const imageEl = document.getElementById("article-image");

    document.title = `${title} | Mahadev Astrologer MA`;

    if (titleEl) titleEl.textContent = title;
    if (contentEl) contentEl.innerHTML = content;

    if (dynamicTitle) {
        dynamicTitle.textContent = `${title} | Mahadev Astrologer MA`;
    }

    // Generate a clean plain-text SEO description.
    let description = entry.summary?.$t || content || "";

    const descriptionDiv = document.createElement("div");
    descriptionDiv.innerHTML = description;
    description = (descriptionDiv.textContent || descriptionDiv.innerText || "")
        .replace(/\s+/g, " ")
        .trim();

    if (description.length > 155) {
        description = description.substring(0, 152).trim() + "...";
    }

    if (dynamicDesc && description) {
        dynamicDesc.setAttribute("content", description);
    }

    // Canonical uses the actual Blogger permalink slug.
    if (canonicalLink && slug) {
        canonicalLink.setAttribute(
            "href",
            `${SITE_URL}/latest-guide/article/${encodeURIComponent(slug)}`
        );
    }

    // Load Blogger thumbnail when available.
    const thumbnail = entry.media$thumbnail?.url;

    if (imageEl && thumbnail) {
        imageEl.src = thumbnail.replace("s72-c", "s1600");
        imageEl.alt = title;
        imageEl.style.display = "block";
    }
};

function loadSingleArticle() {
    const params = new URLSearchParams(window.location.search);
    const legacyPostId = params.get("id");
    const requestedSlug = getRequestedSlug();

    // Preserve existing numeric-ID article links.
    if (legacyPostId) {
        loadFullPostById(legacyPostId);
        return;
    }

    if (!requestedSlug) {
        showArticleError("No article slug was provided in the URL.");
        return;
    }

    findPostBySlug(requestedSlug);
}

document.addEventListener("DOMContentLoaded", loadSingleArticle);
