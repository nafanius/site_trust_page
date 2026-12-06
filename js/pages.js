/**
 * pages.js
 * Dynamic page rendering from Google Sheets (slug + template).
 */

const Pages = (() => {
  let currentLang = 'en';

  function setLanguage(lang) {
    currentLang = lang || 'en';
  }

  /**
   * Render a dynamic page by slug.
   */
  async function renderPage(slug) {
    const container = document.getElementById('page-content');
    if (!container) return;

    if (!slug) {
      container.innerHTML = '<div class="error">Page slug is missing.</div>';
      return;
    }

    container.innerHTML = '<div class="loading">Loading page...</div>';

    const res = await API.page(slug, currentLang);

    if (!res.success || !res.data) {
      const home = (window.Router && Router.buildUrl) ? Router.buildUrl('/', 'en') : '/';
      container.innerHTML = `
        <div class="error">
          <h2>Page not found</h2>
          <p>${escapeHtml(res.error || 'The requested page could not be found.')}</p>
          <p><a href="${home}">Go to homepage</a></p>
        </div>
      `;
      return;
    }

    const page = res.data;
    // Normalize template: trim whitespace, lowercase, map aliases
    let template = String(page.template || 'standard').trim().toLowerCase();
    if (template === 'article') template = 'rich';
    if (!['standard', 'landing', 'contact', 'rich'].includes(template)) {
      template = 'standard';
    }

    // Set SEO meta description as early as possible
    setPageMeta(page);

    let html = '';

    switch (template) {
      case 'landing':
        html = renderLandingTemplate(page, slug);
        break;

      case 'contact':
        html = renderContactTemplate(page, slug);
        break;

      case 'rich':
      case 'article':
        html = renderRichTemplate(page, slug);
        break;

      case 'standard':
      default:
        html = renderStandardTemplate(page, slug);
        break;
    }

    container.innerHTML = html;

    if (window.I18n && typeof I18n.setDocumentTitle === 'function') {
      I18n.setDocumentTitle(page.title);
    }
  }

  function formatPageContent(content) {
    if (!content) return '<p>No content available.</p>';
    return content
      .split(/\n{2,}/)
      .map(block => {
        const safe = escapeHtml(block).replace(/\n/g, '');
        return `<p>${safe}</p>`;
      })
      .join('');
  }

  /**
   * Dynamically update SEO meta tags for the current page.
   * Maximally SEO-friendly: description, and keeps good title handling.
   */
  function setPageMeta(page) {
    // Title is handled by I18n.setDocumentTitle in caller
    if (!page) return;

    const domainName = (typeof CONFIG !== 'undefined' && CONFIG.DOMAIN_NAME)
      ? CONFIG.DOMAIN_NAME
      : '';

    const description = page.meta_description || page.title || '';

    // Update or create meta description
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', escapeHtml(description).slice(0, 160));

    // Optional: update og:title / og:description if present in head
    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle && page.title) ogTitle.setAttribute('content', page.title);

    let ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description.slice(0, 200));

    // og:image if provided
    let ogImage = document.querySelector('meta[property="og:image"]');
    if (page.og_image) {
      if (!ogImage) {
        ogImage = document.createElement('meta');
        ogImage.setAttribute('property', 'og:image');
        document.head.appendChild(ogImage);
      }
      ogImage.setAttribute('content', page.og_image);
    } else {
      if (!ogImage) {
        ogImage = document.createElement('meta');
        ogImage.setAttribute('property', 'og:image');
        document.head.appendChild(ogImage);
      }
      ogImage.setAttribute('content', domainName + '/assets/1.webp');
    }

    if (page.slug) {
      let langSlug = I18n.localizedUrl(page.slug, currentLang);
      if (langSlug.endsWith('/home') || langSlug === 'home') {
        langSlug = langSlug.slice(0, -4);
      }
      const canonicalLink = `${domainName}${langSlug}`;
      let LinkCan = document.querySelector('link[rel="canonical"]');
      if (LinkCan) {
        LinkCan.setAttribute('href', canonicalLink);
      }
      let ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) {
        ogUrl.setAttribute('content', canonicalLink);
      }

      // hreflang alternate links for all supported languages (international SEO)
      const availableLangs = (window.I18n && typeof I18n.getAvailableLanguages === 'function')
        ? I18n.getAvailableLanguages()
        : ['en', 'ru', 'pl'];
       availableLangs.forEach((altLang) => {
         let altPath = I18n.localizedUrl(page.slug, altLang);
         if (altPath.endsWith('/home') || altPath === 'home') {
           altPath = altPath.slice(0, -4);
         }
         const altHref = `${domainName}${altPath}`;
        let existing = document.querySelector(`link[rel="alternate"][hreflang="${altLang}"]`);
        if (!existing) {
          existing = document.createElement('link');
          existing.setAttribute('rel', 'alternate');
          existing.setAttribute('hreflang', altLang);
          document.head.appendChild(existing);
        }
        existing.setAttribute('href', altHref);
      });
      // x-default points to the default language (en)
      let xDefault = document.querySelector('link[rel="alternate"][hreflang="x-default"]');
      if (!xDefault) {
        xDefault = document.createElement('link');
        xDefault.setAttribute('rel', 'alternate');
        xDefault.setAttribute('hreflang', 'x-default');
        document.head.appendChild(xDefault);
      }
      let xDefaultPath = I18n.localizedUrl(page.slug, 'en');
      if (xDefaultPath.endsWith('/home') || xDefaultPath === 'home') {
        xDefaultPath = xDefaultPath.slice(0, -4);
      }
      xDefault.setAttribute('href', `${domainName}${xDefaultPath}`);
    }
  }

  // === SEO-FRIENDLY TEMPLATE RENDERERS ===

  function renderStandardTemplate(page, slug) {
    const imgHtml = page.image
      ? `<img src="${escapeHtml(page.image)}" alt="${escapeHtml(page.title || '')}" style="max-height:380px;width:100%;object-fit:cover;border-radius:8px;margin:1.5rem 0;" loading="lazy">`
      : '';

    // Support rich translatable fields from page_translations
    const lead = page.lead || page.subtitle || page.meta_description || '';
    const extra = page.extra_content || page.extra || '';
    const body = formatPageContent(page.content || '');

    return `
        ${imgHtml}
        ${body}
    `;

  }

  function renderLandingTemplate(page, slug) {
    const imgHtml = page.image
      ? `<img src="${escapeHtml(page.image)}" alt="${escapeHtml(page.title || '')}" class="landing-hero-image">`
      : '';

    const body = formatPageContent(page.content || '');
    const lead = page.lead || page.subtitle || page.meta_description || '';
    const ctaTitle = page.cta_title || page.ctaTitle || 'Ready to get started?';
    const ctaText = page.cta_text || page.ctaText || 'Contact us or explore our latest updates.';
    const ctaLabel = page.cta_label || page.ctaLabel || page.button || 'Get in touch';
    const ctaUrl = page.cta_url || page.ctaUrl || (I18n ? I18n.localizedUrl('/contacts', currentLang) : '/contacts');

    return `
      <article class="page-template landing">
        <header class="landing-hero">
          <div class="landing-hero-content">
            <h1 class="landing-title">${escapeHtml(page.title || slug)}</h1>
            ${lead ? `<p class="landing-lead">${escapeHtml(lead)}</p>` : ''}
          </div>
          ${imgHtml}
        </header>

        <section class="landing-body container">
          <div class="page-content">
            ${body}
          </div>
        </section>

        <section class="landing-cta">
          <div class="container">
            <h2>${escapeHtml(ctaTitle)}</h2>
            <p>${escapeHtml(ctaText)}</p>
            <a href="${escapeHtml(ctaUrl)}" class="btn btn-primary">${escapeHtml(ctaLabel)}</a>
          </div>
        </section>
      </article>
    `;
  }

  function renderContactTemplate(page, slug) {
    const body = formatPageContent(page.content || '');

    // Rich translatable fields from page_translations (or pages)
    // Admins can add any of these columns to page_translations for the contacts row.
    const infoTitle = page.info_title || page.infoTitle || 'Contact Information';
    const formTitle = page.form_title || page.formTitle || 'Send us a message';
    const email = page.contact_email || page.contactEmail || page.email || 'info@trustsite.example';
    const phone = page.contact_phone || page.contactPhone || page.phone || '';
    const address = page.address || page.location || '';
    const formNote = page.form_note || page.formNote || 'This form is for demonstration. Replace with your real form handler.';
    const submitLabel = page.submit_label || page.submitLabel || page.button || 'Send Message';
    const lead = page.lead || page.subtitle || page.meta_description || '';

    const contactDetails = [];
    if (email) contactDetails.push(`<p><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>`);
    if (phone) contactDetails.push(`<p><strong>Phone:</strong> <a href="tel:${escapeHtml(phone)}">${escapeHtml(phone)}</a></p>`);
    if (address) contactDetails.push(`<p><strong>Address:</strong> ${escapeHtml(address)}</p>`);


  }

  function renderRichTemplate(page, slug) {
    const imgHtml = page.image
      ? `<figure class="rich-featured-image">
           <img src="${escapeHtml(page.image)}" alt="${escapeHtml(page.title || '')}" loading="lazy">
         </figure>`
      : '';

    const body = formatPageContent(page.content || '');
    const lead = page.lead || page.subtitle || page.meta_description || '';
    const footerText = page.footer_text || page.footerText || 'Thank you for reading.';
    const moreLabel = page.more_label || page.moreLabel || 'Browse more articles';
    const moreUrl = page.more_url || page.moreUrl || (I18n ? I18n.localizedUrl('/news', currentLang) : '/news');

    return `
      <article class="page-template rich">
        <header class="rich-header">
          <h1>${escapeHtml(page.title || slug)}</h1>
          ${lead ? `<p class="rich-lead">${escapeHtml(lead)}</p>` : ''}
        </header>

        ${imgHtml}

        <div class="rich-content">
          <div class="page-content">
            ${body}
          </div>
        </div>

        <footer class="rich-footer">
          <p>${escapeHtml(footerText)} <a href="${escapeHtml(moreUrl)}">${escapeHtml(moreLabel)}</a></p>
        </footer>
      </article>
    `;
  }


  function escapeHtml(str) {
    if (!str) return '';
    return String(str);
  }

  return {
    renderPage,
    setLanguage,
    setPageMeta,
    // sendForm,
  };
})();

window.Pages = Pages;
